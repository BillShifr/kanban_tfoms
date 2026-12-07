import { boardActionUrl } from './action-url';
import {
  cardsMovedTitle,
  formatActorsLabel,
  memberAddedTitle,
  mentionTitle,
  taskAssignedTitle,
  taskCreatedTitle,
  tasksCreatedBurstTitle,
} from './copy';
import type {
  Notification,
  NotificationGroup,
  NotificationTab,
  NotificationType,
} from './types';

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

const CREATED_BURST_MS = 10 * 60 * 1000;

function cardTitleOf(item: Notification) {
  if (item.target.kind === 'card') return item.target.title;
  return item.payload.cardTitle ?? 'Задача';
}

function groupKey(item: Notification) {
  if (item.type === 'comment.mentioned' && item.target.kind === 'card')
    return `mention:${item.target.id}`;
  if (item.type === 'card.bulk_moved') return `bulk:${item.id}`;
  if (item.type === 'card.created') return `created:${item.id}`;
  if (item.type === 'card.assigned') return `assigned:${item.id}`;
  return `member:${boardIdOf(item)}:${item.id}`;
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
  if (type === 'card.bulk_moved') {
    const cards = newest.payload.cards ?? [];
    const count = cards.length || 1;
    if (count === 1)
      return `Перемещена карточка «${cards[0]?.title ?? 'Карточка'}» на доске «${boardNameOf(newest)}»`;
    return cardsMovedTitle(count, boardNameOf(newest));
  }
  if (type === 'card.created') {
    if (items.length === 1)
      return taskCreatedTitle(boardNameOf(newest), cardTitleOf(newest));
    return tasksCreatedBurstTitle(boardNameOf(newest), items.length);
  }
  if (type === 'card.assigned') return taskAssignedTitle(cardTitleOf(newest));
  if (items.length === 1) return memberAddedTitle(boardNameOf(newest));
  const label = formatActorsLabel(actorNames(items)) ?? 'Коллеги';
  return `${label} добавили вас на доску «${boardNameOf(newest)}»`;
}

function actionFor(type: NotificationType, items: Notification[]) {
  const newest = items[0];
  if (!newest) return '/';
  if (type === 'card.bulk_moved') return boardActionUrl(boardIdOf(newest));
  return newest.actionUrl;
}

export function groupNotifications(items: Notification[]): NotificationGroup[] {
  const sorted = [...items].sort(
    (left, right) => timeValue(right.createdAt) - timeValue(left.createdAt),
  );
  const groups: NotificationGroup[] = [];
  const index = new Map<string, NotificationGroup>();
  for (const item of sorted) {
    if (item.type === 'card.created') {
      const boardId = boardIdOf(item);
      const burst = groups.find((group) => {
        if (group.type !== 'card.created') return false;
        const head = group.notifications[0];
        const oldest = group.notifications[group.notifications.length - 1];
        if (!head || !oldest || boardIdOf(head) !== boardId) return false;
        return (
          timeValue(oldest.createdAt) - timeValue(item.createdAt) <=
          CREATED_BURST_MS
        );
      });
      if (burst) {
        burst.notifications.push(item);
        continue;
      }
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
      (group.type === 'card.bulk_moved' &&
        (group.notifications[0]?.payload.cards?.length ?? 0) > 1) ||
      (group.type === 'card.created' && group.notifications.length > 1);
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
