import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '../db/client.js';
import { notifications, taskAcknowledgements } from '../db/schema.js';
import { isTaskSeen } from './seen.js';
import type { Notification, NotificationDocument } from './types.js';
import type { NotificationDraft } from './types.js';

type Insertable = Pick<typeof db, 'insert'>;
type Database = typeof db;

function document(value: unknown): NotificationDocument | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Partial<NotificationDocument>;
  if (!record.target || !record.detail || typeof record.actionUrl !== 'string')
    return null;
  return {
    actorName: record.actorName ?? null,
    target: record.target,
    detail: record.detail,
    actionUrl: record.actionUrl,
  };
}

export function toNotification(row: {
  id: string;
  type: string;
  actorId: string | null;
  payload: unknown;
  readAt: Date | null;
  createdAt: Date;
  seen?: boolean;
}): Notification | null {
  const payload = document(row.payload);
  if (!payload) return null;
  if (
    row.type !== 'board.member_added' &&
    row.type !== 'comment.mentioned' &&
    row.type !== 'card.bulk_moved' &&
    row.type !== 'card.created' &&
    row.type !== 'card.assigned'
  )
    return null;
  const taskNotice =
    row.type === 'card.created' || row.type === 'card.assigned';
  return {
    id: row.id,
    type: row.type,
    actor: payload.actorName
      ? { id: row.actorId ?? 'removed', name: payload.actorName }
      : null,
    target: payload.target,
    payload: payload.detail,
    isRead: row.readAt != null,
    seen: taskNotice ? Boolean(row.seen) : undefined,
    createdAt: row.createdAt.toISOString(),
    actionUrl: payload.actionUrl,
  };
}

export async function insertNotificationDrafts(
  tx: Insertable,
  drafts: NotificationDraft[],
) {
  if (!drafts.length) return;
  await tx.insert(notifications).values(
    drafts.map((draft) => ({
      id: draft.id,
      recipientId: draft.recipientId,
      type: draft.type,
      actorId: draft.actorId,
      boardId: draft.boardId,
      taskId: draft.taskId,
      commentId: draft.commentId,
      payload: draft.payload,
    })),
  );
}

export async function listNotifications(
  database: Database,
  recipientId: string,
) {
  const rows = await database
    .select({
      id: notifications.id,
      type: notifications.type,
      actorId: notifications.actorId,
      payload: notifications.payload,
      readAt: notifications.readAt,
      createdAt: notifications.createdAt,
      taskId: notifications.taskId,
      seenAt: taskAcknowledgements.acknowledgedAt,
    })
    .from(notifications)
    .leftJoin(
      taskAcknowledgements,
      and(
        eq(taskAcknowledgements.taskId, notifications.taskId),
        eq(taskAcknowledgements.userId, notifications.recipientId),
      ),
    )
    .where(eq(notifications.recipientId, recipientId))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(100);
  return rows.flatMap((row) => {
    const seen =
      row.taskId != null &&
      row.seenAt != null &&
      isTaskSeen(
        [{ taskId: row.taskId, userId: recipientId }],
        row.taskId,
        recipientId,
      );
    const item = toNotification({ ...row, seen });
    return item ? [item] : [];
  });
}

export async function markNotificationSeen(
  database: Database,
  recipientId: string,
  notificationId: string,
) {
  return database.transaction(async (tx) => {
    const existing = (
      await tx
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.id, notificationId),
            eq(notifications.recipientId, recipientId),
          ),
        )
        .limit(1)
    )[0];
    if (!existing) return null;
    if (!existing.taskId) return 'NO_TASK' as const;
    await tx
      .insert(taskAcknowledgements)
      .values({ taskId: existing.taskId, userId: recipientId })
      .onConflictDoNothing();
    const readAt = existing.readAt ?? new Date();
    if (!existing.readAt)
      await tx
        .update(notifications)
        .set({ readAt })
        .where(eq(notifications.id, existing.id));
    return toNotification({
      id: existing.id,
      type: existing.type,
      actorId: existing.actorId,
      payload: existing.payload,
      readAt,
      createdAt: existing.createdAt,
      seen: true,
    });
  });
}

export async function markNotificationRead(
  database: Database,
  recipientId: string,
  notificationId: string,
) {
  const updated = await database
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.id, notificationId),
        eq(notifications.recipientId, recipientId),
        isNull(notifications.readAt),
      ),
    )
    .returning();
  if (updated[0]) return toNotification(updated[0]);
  const existing = await database
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.id, notificationId),
        eq(notifications.recipientId, recipientId),
      ),
    )
    .limit(1);
  return existing[0] ? toNotification(existing[0]) : null;
}

export async function markAllNotificationsRead(
  database: Database,
  recipientId: string,
) {
  const updated = await database
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.recipientId, recipientId),
        isNull(notifications.readAt),
      ),
    )
    .returning({ id: notifications.id });
  return updated.length;
}
