import { boardActionUrl, cardActionUrl } from './action-url';
import type {
  Notification,
  NotificationActor,
  NotificationWorkspaceTarget,
} from './types';

export const FIXTURE_BOARD_ID = 'fixture-board';
export const FIXTURE_CARD_ID = 'fixture-card';
export const FIXTURE_BOARD_NAME = 'Сопровождение';

const ivan: NotificationActor = { id: 'actor-ivan', name: 'Иван Соколов' };
const maria: NotificationActor = { id: 'actor-maria', name: 'Мария Лебедева' };
const pavel: NotificationActor = { id: 'actor-pavel', name: 'Павел Орлов' };
const elena: NotificationActor = { id: 'actor-elena', name: 'Елена Волкова' };
const sergey: NotificationActor = {
  id: 'actor-sergey',
  name: 'Сергей Морозов',
};

function at(
  now: Date,
  { days = 0, minutes = 0 }: { days?: number; minutes?: number },
) {
  const date = new Date(now);
  date.setDate(date.getDate() - days);
  date.setMinutes(date.getMinutes() - minutes);
  return date.toISOString();
}

function boardTarget() {
  return {
    kind: 'board' as const,
    id: FIXTURE_BOARD_ID,
    name: FIXTURE_BOARD_NAME,
    avatarUrl: '/tfoms-yugra-logo.png',
  };
}

export function createFixtureNotifications(now = new Date()): Notification[] {
  const mentions: Notification[] = [
    {
      id: 'mention-1',
      type: 'comment.mentioned',
      actor: pavel,
      target: {
        kind: 'card',
        id: FIXTURE_CARD_ID,
        title: 'Согласовать регламент',
        boardId: FIXTURE_BOARD_ID,
        boardName: FIXTURE_BOARD_NAME,
      },
      payload: {
        commentId: 'comment-1',
        excerpt: 'Нужна ваша проверка вводной части.',
        cardTitle: 'Согласовать регламент',
      },
      isRead: false,
      createdAt: at(now, { minutes: 50 }),
      actionUrl: cardActionUrl(FIXTURE_BOARD_ID, FIXTURE_CARD_ID, 'comment-1'),
    },
    {
      id: 'mention-2',
      type: 'comment.mentioned',
      actor: maria,
      target: {
        kind: 'card',
        id: FIXTURE_CARD_ID,
        title: 'Согласовать регламент',
        boardId: FIXTURE_BOARD_ID,
        boardName: FIXTURE_BOARD_NAME,
      },
      payload: {
        commentId: 'comment-2',
        excerpt: 'Посмотрите, пожалуйста, срок.',
        cardTitle: 'Согласовать регламент',
      },
      isRead: false,
      createdAt: at(now, { minutes: 35 }),
      actionUrl: cardActionUrl(FIXTURE_BOARD_ID, FIXTURE_CARD_ID, 'comment-2'),
    },
    {
      id: 'mention-3',
      type: 'comment.mentioned',
      actor: ivan,
      target: {
        kind: 'card',
        id: FIXTURE_CARD_ID,
        title: 'Согласовать регламент',
        boardId: FIXTURE_BOARD_ID,
        boardName: FIXTURE_BOARD_NAME,
      },
      payload: {
        commentId: 'comment-3',
        excerpt: 'Оставляю решение в комментарии.',
        cardTitle: 'Согласовать регламент',
      },
      isRead: false,
      createdAt: at(now, { minutes: 12 }),
      actionUrl: cardActionUrl(FIXTURE_BOARD_ID, FIXTURE_CARD_ID, 'comment-3'),
    },
  ];
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(15, 10, 0, 0);
  const offlineMember: Notification = {
    id: 'member-offline',
    type: 'board.member_added',
    actor: elena,
    target: boardTarget(),
    payload: {},
    isRead: false,
    createdAt: yesterday.toISOString(),
    actionUrl: boardActionUrl(FIXTURE_BOARD_ID),
  };
  return [...mentions, offlineMember];
}

export function createLiveMemberAdded(now = new Date()): Notification {
  return {
    id: `member-live-${now.getTime()}`,
    type: 'board.member_added',
    actor: sergey,
    target: boardTarget(),
    payload: {},
    isRead: false,
    createdAt: now.toISOString(),
    actionUrl: boardActionUrl(FIXTURE_BOARD_ID),
  };
}

export function createLiveBulkMoves(now = new Date()): Notification[] {
  const createdAt = at(now, { days: 4 });
  return Array.from({ length: 20 }, (_, index) => {
    const number = String(index + 1).padStart(2, '0');
    const cardId = `fixture-live-moved-${number}`;
    const cardTitle = `Пакет ${number}`;
    return {
      id: `live-move-${now.getTime()}-${number}`,
      type: 'card.moved' as const,
      actor: maria,
      target: {
        kind: 'card' as const,
        id: cardId,
        title: cardTitle,
        boardId: FIXTURE_BOARD_ID,
        boardName: FIXTURE_BOARD_NAME,
      },
      payload: {
        batchId: `bulk-live-${now.getTime()}`,
        cardTitle,
        fromColumn: 'В работе',
        toColumn: 'Готово',
      },
      isRead: false,
      createdAt,
      actionUrl: cardActionUrl(FIXTURE_BOARD_ID, cardId),
    };
  });
}

export function retargetNotification(
  item: Notification,
  target: NotificationWorkspaceTarget,
): Notification {
  if (item.target.kind === 'board') {
    if (item.target.id !== FIXTURE_BOARD_ID) return item;
    return {
      ...item,
      target: {
        ...item.target,
        id: target.boardId,
        name: target.boardName,
      },
      actionUrl: boardActionUrl(target.boardId),
    };
  }
  const boardWasFixture = item.target.boardId === FIXTURE_BOARD_ID;
  const canBindCard =
    item.target.id === FIXTURE_CARD_ID && Boolean(target.cardId);
  if (!boardWasFixture && !canBindCard) return item;
  const boardId = boardWasFixture ? target.boardId : item.target.boardId;
  const boardName = boardWasFixture ? target.boardName : item.target.boardName;
  const cardId = canBindCard && target.cardId ? target.cardId : item.target.id;
  const title =
    canBindCard && target.cardTitle ? target.cardTitle : item.target.title;
  return {
    ...item,
    target: {
      ...item.target,
      id: cardId,
      title,
      boardId,
      boardName,
    },
    payload: {
      ...item.payload,
      cardTitle:
        canBindCard && target.cardTitle
          ? target.cardTitle
          : item.payload.cardTitle,
    },
    actionUrl: cardActionUrl(boardId, cardId, item.payload.commentId),
  };
}
