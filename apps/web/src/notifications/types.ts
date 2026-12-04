export const notificationTypes = [
  'board.member_added',
  'comment.mentioned',
  'card.moved',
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

/** Fields the UI needs to render a row. Aggregation keys live here too. */
export type NotificationPayload = {
  commentId?: string;
  excerpt?: string;
  batchId?: string;
  cardTitle?: string;
  fromColumn?: string;
  toColumn?: string;
};

export type Notification = {
  id: string;
  type: NotificationType;
  actor: NotificationActor | null;
  target: NotificationTarget;
  payload: NotificationPayload;
  isRead: boolean;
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

export type NotificationWorkspaceTarget = {
  boardId: string;
  boardName: string;
  cardId?: string;
  cardTitle?: string;
};
