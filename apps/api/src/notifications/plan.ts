import { boardActionUrl, cardActionUrl } from './action-url.js';
import { mentionExcerpt, mentionUserIds } from './mentions.js';
import type { NotificationCardRef, NotificationDraft } from './types.js';

export function displayName(person: {
  firstName?: string | null;
  lastName?: string | null;
  email: string;
}) {
  const full = [person.lastName, person.firstName]
    .filter((value): value is string => Boolean(value))
    .join(' ');
  return full || person.email;
}

export function planMemberAdded(input: {
  id: string;
  recipientId: string;
  actor: { id: string; name: string };
  board: { id: string; name: string };
}): NotificationDraft | null {
  if (input.recipientId === input.actor.id) return null;
  return {
    id: input.id,
    recipientId: input.recipientId,
    type: 'board.member_added',
    actorId: input.actor.id,
    boardId: input.board.id,
    taskId: null,
    commentId: null,
    payload: {
      actorName: input.actor.name,
      target: {
        kind: 'board',
        id: input.board.id,
        name: input.board.name,
      },
      detail: {},
      actionUrl: boardActionUrl(input.board.id),
    },
  };
}

export function planMentions(input: {
  body: string;
  authorId: string;
  actorName: string;
  board: { id: string; name: string };
  task: { id: string; title: string };
  commentId: string;
  accessibleUserIds: ReadonlySet<string>;
  createId: () => string;
}): NotificationDraft[] {
  return mentionUserIds(input.body)
    .filter(
      (userId) =>
        userId !== input.authorId && input.accessibleUserIds.has(userId),
    )
    .map((recipientId) => ({
      id: input.createId(),
      recipientId,
      type: 'comment.mentioned' as const,
      actorId: input.authorId,
      boardId: input.board.id,
      taskId: input.task.id,
      commentId: input.commentId,
      payload: {
        actorName: input.actorName,
        target: {
          kind: 'card' as const,
          id: input.task.id,
          title: input.task.title,
          boardId: input.board.id,
          boardName: input.board.name,
        },
        detail: {
          commentId: input.commentId,
          excerpt: mentionExcerpt(input.body),
          cardTitle: input.task.title,
        },
        actionUrl: cardActionUrl(
          input.board.id,
          input.task.id,
          input.commentId,
        ),
      },
    }));
}

export type BulkMovedCard = {
  id: string;
  title: string;
  assigneeId: string | null;
  fromColumn: string;
  toColumn: string;
};

export type TaskNoticeInput = {
  actor: { id: string; name: string };
  board: { id: string; name: string };
  task: { id: string; title: string };
  assigneeId: string | null;
  /** People who can already see the board. Access alone does not notify. */
  viewerIds: readonly string[];
  createId: () => string;
};

function taskDraft(
  input: TaskNoticeInput,
  recipientId: string,
  type: 'card.created' | 'card.assigned',
): NotificationDraft {
  return {
    id: input.createId(),
    recipientId,
    type,
    actorId: input.actor.id,
    boardId: input.board.id,
    taskId: input.task.id,
    commentId: null,
    payload: {
      actorName: input.actor.name,
      target: {
        kind: 'card',
        id: input.task.id,
        title: input.task.title,
        boardId: input.board.id,
        boardName: input.board.name,
      },
      detail: { cardTitle: input.task.title },
      actionUrl: cardActionUrl(input.board.id, input.task.id),
    },
  };
}

/**
 * A new task notifies everyone who can see the board, except the author.
 * The personal assignee gets `card.assigned` instead of the general notice.
 * Someone outside `viewerIds` gets nothing.
 */
export function planTaskCreated(input: TaskNoticeInput): NotificationDraft[] {
  const viewers = new Set(input.viewerIds);
  const personal =
    input.assigneeId != null &&
    input.assigneeId !== input.actor.id &&
    viewers.has(input.assigneeId);
  const drafts: NotificationDraft[] = [];
  if (personal && input.assigneeId)
    drafts.push(taskDraft(input, input.assigneeId, 'card.assigned'));
  const general: string[] = [];
  for (const viewerId of input.viewerIds) {
    if (!viewers.has(viewerId) || viewerId === input.actor.id) continue;
    if (personal && viewerId === input.assigneeId) continue;
    if (general.includes(viewerId)) continue;
    general.push(viewerId);
  }
  for (const recipientId of general)
    drafts.push(taskDraft(input, recipientId, 'card.created'));
  return drafts;
}

/** Later personal assignment. Does not repeat the general «new task» notice. */
export function planTaskAssigned(input: TaskNoticeInput): NotificationDraft[] {
  if (
    !input.assigneeId ||
    input.assigneeId === input.actor.id ||
    !input.viewerIds.includes(input.assigneeId)
  )
    return [];
  return [taskDraft(input, input.assigneeId, 'card.assigned')];
}

/**
 * One stored notification per recipient, with the whole moved list inside it.
 * The actor is not notified, and access to the board alone is not enough.
 */
export function planBulkMove(input: {
  actor: { id: string; name: string };
  board: { id: string; name: string };
  cards: BulkMovedCard[];
  createId: () => string;
}): NotificationDraft[] {
  if (!input.cards.length) return [];
  const cards: NotificationCardRef[] = input.cards.map((card) => ({
    id: card.id,
    title: card.title,
    actionUrl: cardActionUrl(input.board.id, card.id),
    fromColumn: card.fromColumn,
    toColumn: card.toColumn,
  }));
  const recipients: string[] = [];
  for (const card of input.cards) {
    if (!card.assigneeId || card.assigneeId === input.actor.id) continue;
    if (!recipients.includes(card.assigneeId)) recipients.push(card.assigneeId);
  }
  return recipients.map((recipientId) => ({
    id: input.createId(),
    recipientId,
    type: 'card.bulk_moved' as const,
    actorId: input.actor.id,
    boardId: input.board.id,
    taskId: null,
    commentId: null,
    payload: {
      actorName: input.actor.name,
      target: {
        kind: 'board' as const,
        id: input.board.id,
        name: input.board.name,
      },
      detail: { cards },
      actionUrl: boardActionUrl(input.board.id),
    },
  }));
}
