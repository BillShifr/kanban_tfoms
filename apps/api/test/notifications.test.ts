import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { mentionToken, mentionUserIds } from '../src/notifications/mentions.js';
import {
  planBulkMove,
  planMemberAdded,
  planMentions,
  planTaskAssigned,
  planTaskCreated,
} from '../src/notifications/plan.js';

const board = { id: 'board-1', name: 'Сопровождение' };
const actor = { id: 'actor-1', name: 'Иван Соколов' };

describe('notification writes', () => {
  it('gives board viewers a general notice and the assignee only a personal one', () => {
    let sequence = 0;
    const drafts = planTaskCreated({
      actor: { id: 'author', name: 'Анна Крылова' },
      board,
      task: { id: 'task-1', title: 'Электронный журнал' },
      assigneeId: 'assignee',
      viewerIds: ['member', 'assignee', 'author', 'member'],
      createId: () => `note-${++sequence}`,
    });
    expect(drafts.map((draft) => [draft.recipientId, draft.type])).toEqual([
      ['assignee', 'card.assigned'],
      ['member', 'card.created'],
    ]);
    expect(drafts.some((draft) => draft.recipientId === 'author')).toBe(false);
    expect(drafts.some((draft) => draft.recipientId === 'outsider')).toBe(
      false,
    );
    expect(
      drafts.filter((draft) => draft.recipientId === 'assignee'),
    ).toHaveLength(1);
    for (const draft of drafts) {
      expect(draft.payload.detail).toEqual({
        cardTitle: 'Электронный журнал',
      });
      expect(draft.payload.detail).not.toHaveProperty('excerpt');
      expect(draft.payload.detail).not.toHaveProperty('description');
      expect(draft.taskId).toBe('task-1');
      expect(draft.payload.actionUrl).toBe('/boards/board-1/cards/task-1');
    }
    expect(drafts[1]?.payload.target).toMatchObject({
      kind: 'card',
      title: 'Электронный журнал',
      boardName: 'Сопровождение',
    });
  });

  it('skips an assignee who cannot see the board and still tells the members', () => {
    const drafts = planTaskCreated({
      actor,
      board,
      task: { id: 'task-2', title: 'Регламент' },
      assigneeId: 'outsider',
      viewerIds: ['member', actor.id],
      createId: () => 'note-created',
    });
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      recipientId: 'member',
      type: 'card.created',
    });
    expect(
      planTaskAssigned({
        actor,
        board,
        task: { id: 'task-2', title: 'Регламент' },
        assigneeId: 'outsider',
        viewerIds: ['member'],
        createId: () => 'note-assigned',
      }),
    ).toEqual([]);
  });

  it('does not notify the author when they assign the task to themselves', () => {
    expect(
      planTaskCreated({
        actor,
        board,
        task: { id: 'task-3', title: 'Своя' },
        assigneeId: actor.id,
        viewerIds: [actor.id, 'member'],
        createId: () => 'note-self',
      }).map((draft) => draft.recipientId),
    ).toEqual(['member']);
    expect(
      planTaskAssigned({
        actor,
        board,
        task: { id: 'task-3', title: 'Своя' },
        assigneeId: actor.id,
        viewerIds: [actor.id, 'member'],
        createId: () => 'note-self-assigned',
      }),
    ).toEqual([]);
  });

  it('records a board invite for the added person only', () => {
    const draft = planMemberAdded({
      id: 'note-1',
      recipientId: 'user-2',
      actor,
      board,
    });
    expect(draft).toMatchObject({
      recipientId: 'user-2',
      type: 'board.member_added',
      actorId: actor.id,
    });
    expect(draft?.payload.actionUrl).toBe('/boards/board-1');
    expect(draft?.payload.target).toMatchObject({
      kind: 'board',
      name: 'Сопровождение',
    });
    expect(
      planMemberAdded({
        id: 'note-2',
        recipientId: actor.id,
        actor,
        board,
      }),
    ).toBeNull();
  });

  it('records one mention per person and skips the author', () => {
    const mentioned = crypto.randomUUID();
    const outsider = crypto.randomUUID();
    const body = `Посмотрите ${mentionToken('Мария', mentioned)} и ещё раз ${mentionToken('Мария', mentioned)} ${mentionToken('Чужой', outsider)}`;
    expect(mentionUserIds(body)).toEqual([mentioned, outsider]);
    const drafts = planMentions({
      body,
      authorId: actor.id,
      actorName: actor.name,
      board,
      task: { id: 'task-1', title: 'Регламент' },
      commentId: 'comment-1',
      accessibleUserIds: new Set([mentioned]),
      createId: () => 'mention-1',
    });
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      recipientId: mentioned,
      type: 'comment.mentioned',
      taskId: 'task-1',
      commentId: 'comment-1',
    });
    expect(drafts[0]?.payload.actionUrl).toBe(
      '/boards/board-1/cards/task-1?comment=comment-1',
    );
    expect(drafts[0]?.payload.detail.commentId).toBe('comment-1');
  });

  it('stores a bulk move as one notification with the card list', () => {
    const cards = Array.from({ length: 20 }, (_, index) => ({
      id: `task-${index + 1}`,
      title: `Карточка ${index + 1}`,
      assigneeId: 'assignee-1',
      fromColumn: 'Бэклог',
      toColumn: 'В работе',
    }));
    const drafts = planBulkMove({
      actor,
      board,
      cards,
      createId: () => 'bulk-1',
    });
    expect(drafts).toHaveLength(1);
    expect(drafts[0]?.recipientId).toBe('assignee-1');
    expect(drafts[0]?.type).toBe('card.bulk_moved');
    expect(drafts[0]?.payload.detail.cards).toHaveLength(20);
    expect(drafts[0]?.payload.actionUrl).toBe('/boards/board-1');
    expect(
      planBulkMove({
        actor,
        board,
        cards: cards.map((card) => ({ ...card, assigneeId: actor.id })),
        createId: () => 'bulk-2',
      }),
    ).toEqual([]);
  });
});
