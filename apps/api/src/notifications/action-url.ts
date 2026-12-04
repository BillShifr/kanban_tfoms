export type ParsedNotificationAction =
  | { kind: 'board'; boardId: string }
  | {
      kind: 'card';
      boardId: string;
      cardId: string;
      commentId?: string;
    };

export function boardActionUrl(boardId: string) {
  return `/boards/${encodeURIComponent(boardId)}`;
}

export function cardActionUrl(
  boardId: string,
  cardId: string,
  commentId?: string,
) {
  const path = `/boards/${encodeURIComponent(boardId)}/cards/${encodeURIComponent(cardId)}`;
  if (!commentId) return path;
  return `${path}?comment=${encodeURIComponent(commentId)}`;
}

export function parseNotificationAction(
  url: string,
): ParsedNotificationAction | null {
  const match = /^\/boards\/([^/]+)(?:\/cards\/([^/?]+))?(\?.*)?$/.exec(url);
  if (!match) return null;
  const boardId = decodeURIComponent(match[1] ?? '');
  if (!boardId) return null;
  const cardId = match[2] ? decodeURIComponent(match[2]) : undefined;
  const params = match[3]
    ? new URLSearchParams(match[3].slice(1))
    : new URLSearchParams();
  const commentId = params.get('comment') ?? undefined;
  if (!cardId) return { kind: 'board', boardId };
  return {
    kind: 'card',
    boardId,
    cardId,
    commentId: commentId || undefined,
  };
}
