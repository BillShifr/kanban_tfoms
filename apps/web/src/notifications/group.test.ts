import { describe, expect, it } from 'vitest';
import { parseNotificationAction } from './action-url';
import {
  FIXTURE_CARD_ID,
  createFixtureNotifications,
  createLiveBulkMoves,
  retargetNotification,
} from './fixtures';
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

function move(id: string, createdAt: string, batchId?: string): Notification {
  return {
    id,
    type: 'card.moved',
    actor: actor('Иван Соколов'),
    target: {
      kind: 'card',
      id,
      title: id,
      boardId: 'board-1',
      boardName: 'Сопровождение',
    },
    payload: {
      batchId,
      cardTitle: id,
      fromColumn: 'Бэклог',
      toColumn: 'В работе',
    },
    isRead: false,
    createdAt,
    actionUrl: `/boards/board-1/cards/${id}`,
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

  it('collapses a bulk move into one expandable notification and one toast group', () => {
    const moves = createLiveBulkMoves(now);
    expect(moves).toHaveLength(20);
    const groups = groupNotifications(moves);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.expandable).toBe(true);
    expect(groups[0]?.notifications).toHaveLength(20);
    expect(groups[0]?.title).toBe(
      'Перемещено 20 карточек на доске «Сопровождение»',
    );
    expect(groups[0]?.isRead).toBe(false);
    expect(groups[0]?.actionUrl).toBe('/boards/fixture-board');
  });

  it('collapses a short move burst and keeps a later move separate', () => {
    const burst = groupNotifications([
      move('one', '2026-12-04T10:00:00'),
      move('two', '2026-12-04T10:04:00'),
    ]);
    expect(burst).toHaveLength(1);
    expect(burst[0]?.title).toBe(
      'Перемещено 2 карточки на доске «Сопровождение»',
    );
    const apart = groupNotifications([
      move('early', '2026-12-04T08:00:00'),
      move('late', '2026-12-04T12:00:00'),
    ]);
    expect(apart).toHaveLength(2);
  });

  it('seeds mentions, an offline invite, and date groups', () => {
    const groups = groupNotifications(createFixtureNotifications(now));
    expect(
      groups.filter((group) => group.type === 'comment.mentioned'),
    ).toHaveLength(1);
    expect(
      groups.find((group) => group.type === 'comment.mentioned')?.title,
    ).toBe('Вас упомянули в 3 комментариях');
    const invite = groups.find((group) => group.type === 'board.member_added');
    expect(invite?.title).toBe('Вас добавили на доску «Сопровождение»');
    expect(invite?.isRead).toBe(false);
    expect(groupByDate(groups, now).map((section) => section.label)).toEqual([
      'Сегодня',
      'Вчера',
    ]);
    const withBulk = groupNotifications([
      ...createFixtureNotifications(now),
      ...createLiveBulkMoves(now),
    ]);
    expect(groupByDate(withBulk, now).map((section) => section.label)).toEqual([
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
      [...createFixtureNotifications(now), ...createLiveBulkMoves(now)],
      preferences,
    );
    expect(visible.some((item) => item.type === 'comment.mentioned')).toBe(
      false,
    );
    expect(
      groupNotifications(visible).some(
        (group) => group.type === 'comment.mentioned',
      ),
    ).toBe(false);
  });

  it('retargets the mention card and leaves bulk card ids intact', () => {
    const mentionItem = createFixtureNotifications(now).find(
      (item) => item.id === 'mention-3',
    );
    expect(mentionItem).toBeTruthy();
    const bound = retargetNotification(mentionItem!, {
      boardId: 'board-live',
      boardName: 'Живая доска',
      cardId: 'card-live',
      cardTitle: 'Живая задача',
    });
    expect(bound.target).toMatchObject({
      kind: 'card',
      id: 'card-live',
      title: 'Живая задача',
      boardId: 'board-live',
      boardName: 'Живая доска',
    });
    expect(bound.actionUrl).toBe(
      '/boards/board-live/cards/card-live?comment=comment-3',
    );
    expect(parseNotificationAction(bound.actionUrl)).toEqual({
      kind: 'card',
      boardId: 'board-live',
      cardId: 'card-live',
      commentId: 'comment-3',
    });

    const bulk = retargetNotification(createLiveBulkMoves(now)[0]!, {
      boardId: 'board-live',
      boardName: 'Живая доска',
      cardId: 'card-live',
      cardTitle: 'Живая задача',
    });
    expect(bulk.target.kind === 'card' && bulk.target.id).not.toBe(
      FIXTURE_CARD_ID,
    );
    expect(bulk.target.kind === 'card' && bulk.target.id).not.toBe('card-live');
    expect(bulk.target.kind === 'card' && bulk.target.boardId).toBe(
      'board-live',
    );
  });
});
