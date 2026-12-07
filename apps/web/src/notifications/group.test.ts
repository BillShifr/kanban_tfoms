import { describe, expect, it } from 'vitest';
import { parseNotificationAction } from './action-url';
import {
  filterNotificationGroups,
  groupNotifications,
  markItemsRead,
  unreadGroupCount,
} from './group';
import {
  defaultNotificationPreferences,
  selectInAppNotifications,
} from './preferences';
import { groupByDate } from './time';
import type { Notification, NotificationActor } from './types';

const now = new Date('2026-12-04T12:00:00');

function actor(name: string): NotificationActor {
  return { id: name, name };
}

function mention(
  id: string,
  name: string,
  createdAt: string,
  isRead = false,
  cardId = 'card-1',
): Notification {
  return {
    id,
    type: 'comment.mentioned',
    actor: actor(name),
    target: {
      kind: 'card',
      id: cardId,
      title: 'Согласовать регламент',
      boardId: 'board-1',
      boardName: 'Доска',
    },
    payload: { commentId: id, excerpt: 'Текст' },
    isRead,
    createdAt,
    actionUrl: `/boards/board-1/cards/${cardId}?comment=${id}`,
  };
}

function bulk(createdAt: string, count: number): Notification {
  return {
    id: `bulk-${createdAt}`,
    type: 'card.bulk_moved',
    actor: actor('Иван Соколов'),
    target: { kind: 'board', id: 'board-1', name: 'Сопровождение' },
    payload: {
      cards: Array.from({ length: count }, (_, index) => ({
        id: `card-${index + 1}`,
        title: `Карточка ${index + 1}`,
        actionUrl: `/boards/board-1/cards/card-${index + 1}`,
        fromColumn: 'Бэклог',
        toColumn: 'В работе',
      })),
    },
    isRead: false,
    createdAt,
    actionUrl: '/boards/board-1',
  };
}

function created(
  id: string,
  title: string,
  createdAt: string,
  boardId = 'board-1',
  boardName = 'Сопровождение',
): Notification {
  return {
    id,
    type: 'card.created',
    actor: actor('Анна Крылова'),
    target: {
      kind: 'card',
      id,
      title,
      boardId,
      boardName,
    },
    payload: { cardTitle: title },
    isRead: false,
    createdAt,
    actionUrl: `/boards/${boardId}/cards/${id}`,
  };
}

function assigned(id: string, title: string, createdAt: string): Notification {
  return {
    id,
    type: 'card.assigned',
    actor: actor('Анна Крылова'),
    target: {
      kind: 'card',
      id,
      title,
      boardId: 'board-1',
      boardName: 'Сопровождение',
    },
    payload: { cardTitle: title },
    isRead: false,
    seen: true,
    createdAt,
    actionUrl: `/boards/board-1/cards/${id}`,
  };
}

function invite(createdAt: string): Notification {
  return {
    id: `invite-${createdAt}`,
    type: 'board.member_added',
    actor: actor('Елена Волкова'),
    target: { kind: 'board', id: 'board-1', name: 'Сопровождение' },
    payload: {},
    isRead: false,
    createdAt,
    actionUrl: '/boards/board-1',
  };
}

describe('notification grouping', () => {
  it('collapses mentions on one card into one unread item', () => {
    const items = [
      mention('c1', 'Павел Орлов', '2026-12-04T10:00:00'),
      mention('c2', 'Мария Лебедева', '2026-12-04T10:20:00', true),
      mention('c3', 'Иван Соколов', '2026-12-04T10:40:00'),
    ];
    const groups = groupNotifications(items);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.title).toBe('Вас упомянули в 3 комментариях');
    expect(groups[0]?.actorsLabel).toBe('Иван и ещё 2 человека');
    expect(groups[0]?.isRead).toBe(false);
    expect(groups[0]?.actionUrl).toBe(
      '/boards/board-1/cards/card-1?comment=c3',
    );
    expect(unreadGroupCount(groups)).toBe(1);

    const stillUnread = groupNotifications(
      markItemsRead(items, new Set(['c3'])),
    );
    expect(stillUnread[0]?.isRead).toBe(false);
    expect(filterNotificationGroups(stillUnread, 'unread')).toHaveLength(1);

    const read = groupNotifications(markItemsRead(items, 'all'));
    expect(read[0]?.isRead).toBe(true);
    expect(filterNotificationGroups(read, 'unread')).toHaveLength(0);
    expect(filterNotificationGroups(read, 'mentions')).toHaveLength(1);
    expect(filterNotificationGroups(read, 'all')).toHaveLength(1);
  });

  it('keeps mentions on different cards apart', () => {
    const groups = groupNotifications([
      mention('a', 'Иван Соколов', '2026-12-04T10:00:00', false, 'card-a'),
      mention('b', 'Мария Лебедева', '2026-12-04T10:05:00', false, 'card-b'),
    ]);
    expect(groups).toHaveLength(2);
    expect(
      groups.every((group) => group.title === 'Вас упомянули в комментарии'),
    ).toBe(true);
  });

  it('labels four actors as «Иван и ещё 3 человека»', () => {
    const groups = groupNotifications([
      mention('a', 'Анна Крылова', '2026-12-04T09:00:00'),
      mention('b', 'Павел Орлов', '2026-12-04T09:10:00'),
      mention('c', 'Мария Лебедева', '2026-12-04T09:20:00'),
      mention('d', 'Иван Соколов', '2026-12-04T09:30:00'),
    ]);
    expect(groups[0]?.title).toBe('Вас упомянули в 4 комментариях');
    expect(groups[0]?.actorsLabel).toBe('Иван и ещё 3 человека');
  });

  it('collapses a burst of new tasks on one board and keeps assignment apart', () => {
    const groups = groupNotifications([
      created('a', 'Журнал', '2026-12-04T10:00:00'),
      created('b', 'Регламент', '2026-12-04T10:04:00'),
      created('c', 'Отчёт', '2026-12-04T10:08:00'),
      created('other', 'Чужая', '2026-12-04T10:06:00', 'board-2', 'Архив'),
      assigned('assigned-task', 'Личная', '2026-12-04T10:05:00'),
    ]);
    const burst = groups.find(
      (group) => group.type === 'card.created' && group.expandable,
    );
    expect(burst?.title).toBe('На доске «Сопровождение» 3 новые задачи');
    expect(burst?.notifications.map((item) => item.id)).toEqual([
      'c',
      'b',
      'a',
    ]);
    expect(burst?.notifications.map((item) => item.actionUrl)).toEqual([
      '/boards/board-1/cards/c',
      '/boards/board-1/cards/b',
      '/boards/board-1/cards/a',
    ]);
    expect(
      groups.find((group) => group.notifications[0]?.id === 'other')?.title,
    ).toBe('На доске «Архив» новая задача «Чужая»');
    const personal = groups.find((group) => group.type === 'card.assigned');
    expect(personal?.title).toBe('Вам назначена задача «Личная»');
    expect(personal?.expandable).toBe(false);
    expect(personal?.notifications[0]?.seen).toBe(true);
  });

  it('keeps a bulk move as one expandable notification', () => {
    const groups = groupNotifications([bulk('2026-12-01T12:00:00', 20)]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.expandable).toBe(true);
    expect(groups[0]?.notifications).toHaveLength(1);
    expect(groups[0]?.notifications[0]?.payload.cards).toHaveLength(20);
    expect(groups[0]?.title).toBe(
      'Перемещено 20 карточек на доске «Сопровождение»',
    );
    expect(groups[0]?.actionUrl).toBe('/boards/board-1');
    expect(parseNotificationAction(groups[0]?.actionUrl ?? '')).toEqual({
      kind: 'board',
      boardId: 'board-1',
    });
  });

  it('groups mentions, an invite, and a bulk move by date', () => {
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(15, 10, 0, 0);
    const groups = groupNotifications([
      mention('c1', 'Павел Орлов', '2026-12-04T11:10:00'),
      mention('c2', 'Мария Лебедева', '2026-12-04T11:25:00'),
      mention('c3', 'Иван Соколов', '2026-12-04T11:48:00'),
      invite(yesterday.toISOString()),
      bulk('2026-11-30T12:00:00', 20),
    ]);
    expect(
      groups.find((group) => group.type === 'comment.mentioned')?.title,
    ).toBe('Вас упомянули в 3 комментариях');
    expect(
      groups.find((group) => group.type === 'board.member_added')?.title,
    ).toBe('Вас добавили на доску «Сопровождение»');
    expect(groupByDate(groups, now).map((section) => section.label)).toEqual([
      'Сегодня',
      'Вчера',
      'Ранее',
    ]);
  });

  it('hides event types switched off in preferences', () => {
    const preferences = {
      ...defaultNotificationPreferences(),
      'comment.mentioned': 'off' as const,
    };
    const visible = selectInAppNotifications(
      [
        mention('c1', 'Иван Соколов', '2026-12-04T11:00:00'),
        bulk('2026-12-04T11:00:00', 2),
      ],
      preferences,
    );
    expect(visible.some((item) => item.type === 'comment.mentioned')).toBe(
      false,
    );
    expect(visible).toHaveLength(1);
    expect(visible[0]?.type).toBe('card.bulk_moved');
  });
});
