import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { mentionToken, mentionUserIds } from '../src/notifications/mentions.js';
import {
  planBulkMove,
  planMemberAdded,
  planMentions,
} from '../src/notifications/plan.js';

const board = { id: 'board-1', name: 'Сопровождение' };
const actor = { id: 'actor-1', name: 'Иван Соколов' };

describe('notification writes', () => {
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
