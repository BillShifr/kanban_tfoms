export const notificationTypes = [
  'board.member_added',
  'comment.mentioned',
  'card.bulk_moved',
  'card.created',
  'card.assigned',
] as const;

export type NotificationType = (typeof notificationTypes)[number];

export type NotificationChannel = 'in-app' | 'push' | 'email' | 'off';

export type NotificationPreferences = Record<
  NotificationType,
  NotificationChannel
>;

export type NotificationActor = {
  id: string;
  name: string;
  avatarUrl?: string | null;
};

export type NotificationBoardTarget = {
  kind: 'board';
  id: string;
  name: string;
  avatarUrl?: string | null;
};

export type NotificationCardTarget = {
  kind: 'card';
  id: string;
  title: string;
  boardId: string;
  boardName: string;
};

export type NotificationTarget =
  NotificationBoardTarget | NotificationCardTarget;

export type NotificationCardRef = {
  id: string;
  title: string;
  actionUrl: string;
  fromColumn?: string;
  toColumn?: string;
};

/** Fields the UI needs to render a row. */
export type NotificationPayload = {
  commentId?: string;
  excerpt?: string;
  cardTitle?: string;
  fromColumn?: string;
  toColumn?: string;
  cards?: NotificationCardRef[];
};

export type Notification = {
  id: string;
  type: NotificationType;
  actor: NotificationActor | null;
  target: NotificationTarget;
  payload: NotificationPayload;
  isRead: boolean;
  /** Same task acknowledgement as the green eye on the card. */
  seen?: boolean;
  createdAt: string;
  actionUrl: string;
};

export type NotificationGroup = {
  id: string;
  type: NotificationType;
  notifications: Notification[];
  isRead: boolean;
  createdAt: string;
  actionUrl: string;
  title: string;
  actorsLabel: string | null;
  expandable: boolean;
};

export type NotificationTab = 'all' | 'unread' | 'mentions';

/** Snapshot stored with the row so the list does not depend on later renames. */
export type NotificationDocument = {
  actorName: string | null;
  target: NotificationTarget;
  detail: NotificationPayload;
  actionUrl: string;
};

export type NotificationDraft = {
  id: string;
  recipientId: string;
  type: NotificationType;
  actorId: string | null;
  boardId: string | null;
  taskId: string | null;
  commentId: string | null;
  payload: NotificationDocument;
};
