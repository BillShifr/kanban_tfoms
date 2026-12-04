import crypto from 'node:crypto';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { boards, columns, taskEvents, tasks } from '../db/schema.js';
import { displayName, planBulkMove } from './plan.js';
import { insertNotificationDrafts } from './store.js';

export async function bulkMoveTasks(input: {
  actor: {
    id: string;
    email: string;
    firstName?: string | null;
    lastName?: string | null;
  };
  boardId: string;
  columnId: string;
  taskIds: string[];
}): Promise<
  { ok: false; status: number; code: string } | { ok: true; moved: number }
> {
  const taskIds = [...new Set(input.taskIds)];
  if (!taskIds.length)
    return { ok: false, status: 400, code: 'VALIDATION_ERROR' };
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from boards where id = ${input.boardId} for update`,
    );
    const board = (
      await tx
        .select({ id: boards.id, name: boards.name })
        .from(boards)
        .where(eq(boards.id, input.boardId))
        .limit(1)
    )[0];
    if (!board) return { ok: false, status: 404, code: 'BOARD_NOT_FOUND' };
    const target = (
      await tx
        .select({
          id: columns.id,
          name: columns.name,
          isCompletion: columns.isCompletion,
        })
        .from(columns)
        .where(
          and(
            eq(columns.id, input.columnId),
            eq(columns.boardId, input.boardId),
            isNull(columns.archivedAt),
          ),
        )
        .limit(1)
    )[0];
    if (!target) return { ok: false, status: 404, code: 'COLUMN_NOT_FOUND' };
    const found = await tx
      .select({
        id: tasks.id,
        title: tasks.title,
        columnId: tasks.columnId,
        assigneeId: tasks.assigneeId,
        completedAt: tasks.completedAt,
        columnName: columns.name,
      })
      .from(tasks)
      .innerJoin(columns, eq(columns.id, tasks.columnId))
      .where(
        and(
          eq(tasks.boardId, input.boardId),
          inArray(tasks.id, taskIds),
          isNull(tasks.archivedAt),
        ),
      );
    if (found.length !== taskIds.length)
      return { ok: false, status: 404, code: 'TASK_NOT_FOUND' };
    const moving = found.filter((task) => task.columnId !== target.id);
    if (!moving.length) return { ok: true, moved: 0 };
    const movingIds = new Set(moving.map((task) => task.id));
    const sourceColumnIds = [...new Set(moving.map((task) => task.columnId))];
    await tx.execute(
      sql`select id from tasks where column_id in ${[...sourceColumnIds, target.id]} and archived_at is null for update`,
    );
    const now = new Date();
    const renumber = async (columnId: string, extra: typeof moving) => {
      const current = await tx
        .select({ id: tasks.id })
        .from(tasks)
        .where(and(eq(tasks.columnId, columnId), isNull(tasks.archivedAt)))
        .orderBy(tasks.position, tasks.id);
      const kept = current.filter((task) => !movingIds.has(task.id));
      const ordered = [...kept, ...extra];
      for (const [index, task] of ordered.entries()) {
        const moved = moving.find((item) => item.id === task.id);
        await tx
          .update(tasks)
          .set({
            columnId,
            position: String(index + 1),
            updatedAt: now,
            ...(moved
              ? {
                  completedAt: target.isCompletion
                    ? (moved.completedAt ?? now)
                    : null,
                }
              : {}),
          })
          .where(eq(tasks.id, task.id));
      }
    };
    for (const columnId of sourceColumnIds) await renumber(columnId, []);
    await renumber(target.id, moving);
    await tx.insert(taskEvents).values(
      moving.map((task) => ({
        id: crypto.randomUUID(),
        taskId: task.id,
        actorId: input.actor.id,
        type: 'column_changed' as const,
        fromColumnId: task.columnId,
        fromColumnName: task.columnName,
        toColumnId: target.id,
        toColumnName: target.name,
      })),
    );
    const drafts = planBulkMove({
      actor: { id: input.actor.id, name: displayName(input.actor) },
      board,
      cards: moving.map((task) => ({
        id: task.id,
        title: task.title,
        assigneeId: task.assigneeId,
        fromColumn: task.columnName,
        toColumn: target.name,
      })),
      createId: () => crypto.randomUUID(),
    });
    await insertNotificationDrafts(tx, drafts);
    return { ok: true, moved: moving.length };
  });
}
