export function isTaskSeen(
  rows: readonly { taskId: string; userId: string }[],
  taskId: string,
  userId: string,
) {
  return rows.some((row) => row.taskId === taskId && row.userId === userId);
}

/** «Увидел» and the card eye share one acknowledgement. Seeing also reads the notice. */
export function markNotificationSeen<
  T extends { isRead: boolean; seen?: boolean },
>(item: T): T {
  return { ...item, seen: true, isRead: true };
}

/** Clearing the eye does not make the notification unread again. */
export function clearTaskSeen<T extends { isRead: boolean; seen?: boolean }>(
  item: T,
): T {
  return { ...item, seen: false };
}
