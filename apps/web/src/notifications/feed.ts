import {
  createFixtureNotifications,
  createLiveBulkMoves,
  createLiveMemberAdded,
  retargetNotification,
} from './fixtures';
import { markItemsRead } from './group';
import type { Notification, NotificationWorkspaceTarget } from './types';

const STORAGE_KEY = 'kanban.notifications.v1';

type FeedState = {
  items: Notification[];
  liveMemberInjected: boolean;
  liveBulkInjected: boolean;
  pendingAnnounceIds: string[];
};

let memory: FeedState | null = null;
let workspaceTarget: NotificationWorkspaceTarget | null = null;
const scheduled = { member: false, bulk: false };

function emptyState(): FeedState {
  return {
    items: createFixtureNotifications(),
    liveMemberInjected: false,
    liveBulkInjected: false,
    pendingAnnounceIds: [],
  };
}

function isNotification(value: unknown): value is Notification {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<Notification>;
  return (
    typeof item.id === 'string' &&
    typeof item.type === 'string' &&
    typeof item.createdAt === 'string' &&
    typeof item.isRead === 'boolean' &&
    typeof item.actionUrl === 'string' &&
    !!item.target &&
    !!item.payload
  );
}

function normalize(value: unknown): FeedState | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Partial<FeedState>;
  if (!Array.isArray(record.items)) return null;
  return {
    items: record.items.filter(isNotification),
    liveMemberInjected: Boolean(record.liveMemberInjected),
    liveBulkInjected: Boolean(record.liveBulkInjected),
    pendingAnnounceIds: Array.isArray(record.pendingAnnounceIds)
      ? record.pendingAnnounceIds.filter(
          (id): id is string => typeof id === 'string',
        )
      : [],
  };
}

function readRaw(): FeedState {
  if (typeof localStorage === 'undefined') {
    memory ??= emptyState();
    return memory;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = emptyState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = normalize(JSON.parse(raw) as unknown);
    if (!parsed) {
      const seeded = emptyState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return parsed;
  } catch {
    memory ??= emptyState();
    return memory;
  }
}

function writeRaw(state: FeedState) {
  memory = state;
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* Keep the in-memory feed when the browser refuses storage. */
  }
}

function withTarget(items: Notification[]) {
  if (!workspaceTarget) return items;
  return items.map((item) => retargetNotification(item, workspaceTarget!));
}

function persistRetarget(state: FeedState) {
  if (!workspaceTarget) return state;
  let changed = false;
  const items = state.items.map((item) => {
    const next = retargetNotification(item, workspaceTarget!);
    if (next !== item) changed = true;
    return next;
  });
  if (!changed) return state;
  const next = { ...state, items };
  writeRaw(next);
  return next;
}

export function setNotificationWorkspaceTarget(
  target: NotificationWorkspaceTarget | null,
) {
  workspaceTarget = target;
}

export function readNotificationFeed() {
  return persistRetarget(readRaw()).items;
}

export function peekPendingAnnounceIds() {
  return readRaw().pendingAnnounceIds;
}

export function acknowledgeAnnounced(ids: readonly string[]) {
  if (!ids.length) return;
  const state = readRaw();
  const drop = new Set(ids);
  writeRaw({
    ...state,
    pendingAnnounceIds: state.pendingAnnounceIds.filter((id) => !drop.has(id)),
  });
}

export function markNotificationsRead(ids: ReadonlySet<string> | 'all') {
  const state = persistRetarget(readRaw());
  const items = markItemsRead(state.items, ids);
  writeRaw({ ...state, items });
  return items;
}

function appendLive(items: Notification[], kind: 'member' | 'bulk') {
  const state = readRaw();
  if (kind === 'member' && state.liveMemberInjected) return;
  if (kind === 'bulk' && state.liveBulkInjected) return;
  const stamped = withTarget(items);
  const known = new Set(state.items.map((item) => item.id));
  const fresh = stamped.filter((item) => !known.has(item.id));
  writeRaw({
    ...state,
    liveMemberInjected: kind === 'member' ? true : state.liveMemberInjected,
    liveBulkInjected: kind === 'bulk' ? true : state.liveBulkInjected,
    items: [...fresh, ...state.items],
    pendingAnnounceIds: [
      ...state.pendingAnnounceIds,
      ...fresh.map((item) => item.id),
    ],
  });
}

/**
 * Delivers session events once a board exists. Stored fixture rows are already
 * in the feed and are not announced again.
 */
export function ensureLiveDelivery(onChange: () => void) {
  if (typeof window === 'undefined') return;
  const state = readRaw();
  if (!state.liveMemberInjected && !scheduled.member) {
    scheduled.member = true;
    window.setTimeout(() => {
      scheduled.member = false;
      appendLive([createLiveMemberAdded(new Date())], 'member');
      onChange();
    }, 900);
  }
  if (!state.liveBulkInjected && !scheduled.bulk) {
    scheduled.bulk = true;
    window.setTimeout(() => {
      scheduled.bulk = false;
      appendLive(createLiveBulkMoves(new Date()), 'bulk');
      onChange();
    }, 2600);
  }
}
