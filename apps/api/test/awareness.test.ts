import { describe, expect, it } from 'vitest';
import {
  awarenessEmptyCopy,
  buildAwareness,
  canReadAwareness,
  filterAwareness,
  unseenOrOverdueCount,
} from '../src/awareness/summary.js';
import {
  clearTaskSeen,
  isTaskSeen,
  markNotificationSeen,
} from '../src/notifications/seen.js';
import {
  columnAfterRename,
  columnArchiveRefusal,
} from '../src/columns/rules.js';

const now = new Date('2026-12-07T12:00:00.000Z');

describe('backlog column', () => {
  it('cannot be deleted, and renaming does not remove the backlog flag', () => {
    expect(
      columnArchiveRefusal({
        isBacklog: true,
        isCompletion: false,
        hasTasks: false,
        activeColumnCount: 3,
      }),
    ).toBe('BACKLOG_COLUMN');
    expect(
      columnAfterRename(
        { id: 'column-1', name: 'Бэклог', isBacklog: true },
        'Входящие',
      ),
    ).toEqual({ id: 'column-1', name: 'Входящие', isBacklog: true });
  });
});

describe('task seen', () => {
  it('uses one acknowledgement for the notification eye and the card eye', () => {
    const rows = [{ taskId: 'task-1', userId: 'member' }];
    const seen = isTaskSeen(rows, 'task-1', 'member');
    const notification = { id: 'note-1', isRead: false, seen };
    const card = { acknowledgedByMe: seen };
    expect(notification.seen).toBe(true);
    expect(card.acknowledgedByMe).toBe(notification.seen);

    const marked = markNotificationSeen(notification);
    expect(markNotificationSeen(marked)).toEqual({
      id: 'note-1',
      isRead: true,
      seen: true,
    });

    const cleared = clearTaskSeen({ ...marked, isRead: true });
    expect(cleared.seen).toBe(false);
    expect(cleared.isRead).toBe(true);
    expect(isTaskSeen(rows, 'task-1', 'someone-else')).toBe(false);
  });
});

describe('board awareness', () => {
  const tasks = buildAwareness(
    [
      {
        id: 'fresh',
        title: 'Свежая',
        createdAt: '2026-12-07T08:00:00.000Z',
        people: [
          {
            userId: 'member',
            name: 'Мария Лебедева',
            seenAt: null,
            accessSince: '2026-11-01T00:00:00.000Z',
          },
        ],
      },
      {
        id: 'overdue',
        title: 'Журнал',
        createdAt: '2026-12-04T12:00:00.000Z',
        people: [
          {
            userId: 'member',
            name: 'Мария Лебедева',
            seenAt: null,
            accessSince: '2026-11-01T00:00:00.000Z',
          },
          {
            userId: 'viewer',
            name: 'Иван Соколов',
            seenAt: '2026-12-05T12:00:00.000Z',
            accessSince: '2026-11-01T00:00:00.000Z',
          },
        ],
      },
      {
        id: 'joined-later',
        title: 'Поздний доступ',
        createdAt: '2026-12-01T12:00:00.000Z',
        people: [
          {
            userId: 'newcomer',
            name: 'Павел Орлов',
            seenAt: null,
            accessSince: '2026-12-06T12:00:00.000Z',
          },
        ],
      },
    ],
    now,
  );

  it('shows the owner a task that nobody has seen for 3 days', () => {
    const overdue = filterAwareness(tasks, 'overdue');
    expect(overdue.map((task) => task.id)).toEqual(['overdue']);
    expect(overdue[0]?.people[0]).toMatchObject({
      userId: 'member',
      seenAt: null,
      ageDays: 3,
    });
    expect(overdue[0]?.people[1]?.seenAt).toBe('2026-12-05T12:00:00.000Z');
    expect(filterAwareness(tasks, 'unseen').map((task) => task.id)).toEqual([
      'overdue',
      'joined-later',
      'fresh',
    ]);
    expect(unseenOrOverdueCount(tasks)).toBe(3);
    expect(filterAwareness(tasks, 'all')).toHaveLength(3);
  });

  it('starts the timer when the task appeared for the person', () => {
    const late = tasks.find((task) => task.id === 'joined-later');
    expect(late?.people[0]?.ageDays).toBe(1);
    expect(filterAwareness([late!], 'overdue')).toEqual([]);
  });

  it('hides the owner summary from a board member', () => {
    expect(canReadAwareness('member', 'owner')).toBe(false);
    expect(canReadAwareness('owner', 'owner')).toBe(true);
    expect(awarenessEmptyCopy('overdue')).toBe(
      'Нет задач, которые не смотрели дольше 3 дней',
    );
    expect(awarenessEmptyCopy('unseen')).not.toBe(awarenessEmptyCopy('all'));
  });
});
