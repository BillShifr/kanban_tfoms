import { boardActionUrl } from './action-url';
import {
  cardsMovedTitle,
  formatActorsLabel,
  memberAddedTitle,
  mentionTitle,
} from './copy';
import type {
  Notification,
  NotificationGroup,
  NotificationTab,
  NotificationType,
} from './types';

const MOVE_WINDOW_MS = 10 * 60 * 1000;

function timeValue(iso: string) {
  const value = Date.parse(iso);
  return Number.isNaN(value) ? 0 : value;
}

function boardIdOf(item: Notification) {
  return item.target.kind === 'board' ? item.target.id : item.target.boardId;
}

function boardNameOf(item: Notification) {
  return item.target.kind === 'board'
    ? item.target.name
    : item.target.boardName;
}

function cardTitleOf(item: Notification) {
  if (item.payload.cardTitle) return item.payload.cardTitle;
  return item.target.kind === 'card' ? item.target.title : 'Карточка';
}

function groupKey(item: Notification) {
  if (item.type === 'comment.mentioned' && item.target.kind === 'card')
    return `mention:${item.target.id}`;
  if (item.type === 'card.moved' && item.payload.batchId)
    return `move:${boardIdOf(item)}:batch:${item.payload.batchId}`;
  if (item.type === 'card.moved') return `move:${item.id}`;
  const batch = item.payload.batchId ?? item.id;
  return `member:${boardIdOf(item)}:${batch}`;
}

function matchingBurst(groups: NotificationGroup[], item: Notification) {
  if (item.type !== 'card.moved' || item.payload.batchId) return undefined;
  const boardId = boardIdOf(item);
  const stamp = timeValue(item.createdAt);
  return groups.find((group) => {
    const newest = group.notifications[0];
    if (!newest || group.type !== 'card.moved' || newest.payload.batchId)
      return false;
    if (boardIdOf(newest) !== boardId) return false;
    return Math.abs(timeValue(newest.createdAt) - stamp) <= MOVE_WINDOW_MS;
  });
}

function actorNames(items: Notification[]) {
  const names: string[] = [];
  for (const item of items) {
    if (item.actor?.name) names.push(item.actor.name);
  }
  return names;
}

function titleFor(type: NotificationType, items: Notification[]) {
  const newest = items[0];
  if (!newest) return 'Уведомление';
  if (type === 'comment.mentioned') return mentionTitle(items.length);
  if (type === 'card.moved') {
    if (items.length === 1)
      return `Перемещена карточка «${cardTitleOf(newest)}» на доске «${boardNameOf(newest)}»`;
    return cardsMovedTitle(items.length, boardNameOf(newest));
  }
  if (items.length === 1) return memberAddedTitle(boardNameOf(newest));
  const label = formatActorsLabel(actorNames(items)) ?? 'Коллеги';
  return `${label} добавили вас на доску «${boardNameOf(newest)}»`;
}

function actionFor(type: NotificationType, items: Notification[]) {
  const newest = items[0];
  if (!newest) return '/';
  if (type === 'card.moved' && items.length > 1)
    return boardActionUrl(boardIdOf(newest));
  return newest.actionUrl;
}

export function groupNotifications(items: Notification[]): NotificationGroup[] {
  const sorted = [...items].sort(
    (left, right) => timeValue(right.createdAt) - timeValue(left.createdAt),
  );
  const groups: NotificationGroup[] = [];
  const index = new Map<string, NotificationGroup>();
  for (const item of sorted) {
    const burst = matchingBurst(groups, item);
    if (burst) {
      burst.notifications.push(item);
      continue;
    }
    const key = groupKey(item);
    const existing = index.get(key);
    if (existing) {
      existing.notifications.push(item);
      continue;
    }
    const group: NotificationGroup = {
      id: key,
      type: item.type,
      notifications: [item],
      isRead: false,
      createdAt: item.createdAt,
      actionUrl: item.actionUrl,
      title: '',
      actorsLabel: null,
      expandable: false,
    };
    index.set(key, group);
    groups.push(group);
  }
  for (const group of groups) {
    const newest = group.notifications[0];
    group.createdAt = newest?.createdAt ?? group.createdAt;
    group.isRead = group.notifications.every((item) => item.isRead);
    group.title = titleFor(group.type, group.notifications);
    group.actorsLabel = formatActorsLabel(actorNames(group.notifications));
    group.actionUrl = actionFor(group.type, group.notifications);
    group.expandable =
      group.type === 'card.moved' && group.notifications.length > 1;
  }
  return groups;
}

export function unreadGroupCount(groups: readonly NotificationGroup[]) {
  return groups.filter((group) => !group.isRead).length;
}

export function filterNotificationGroups(
  groups: NotificationGroup[],
  tab: NotificationTab,
) {
  if (tab === 'unread') return groups.filter((group) => !group.isRead);
  if (tab === 'mentions')
    return groups.filter((group) => group.type === 'comment.mentioned');
  return groups;
}

export function markItemsRead(
  items: Notification[],
  ids: ReadonlySet<string> | 'all',
) {
  return items.map((item) =>
    ids === 'all' || ids.has(item.id) ? { ...item, isRead: true } : item,
  );
}
