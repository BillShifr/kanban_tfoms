import './set-database-url.js';
import crypto from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool, type PoolClient } from 'pg';
import {
  migrationChecksum,
  runMigrations,
  shippedMigrationRewrites,
} from '../src/migrate.js';

const databaseUrl = process.env.TEST_DATABASE_URL;
const database = describe.skipIf(!databaseUrl);
const migrationDirectory = fileURLToPath(
  new URL('../drizzle/', import.meta.url),
);

type ColumnRow = {
  id: string;
  name: string;
  position: string;
  is_backlog: boolean;
  is_completion: boolean;
  archived: boolean;
};

type TaskRow = {
  id: string;
  column_id: string;
  assignee_id: string | null;
  title: string;
  position: string;
  updated_at: Date;
};

async function applyMigrationFiles(
  target: Pool,
  untilExclusive: string,
  fromInclusive = '',
) {
  await target.query(
    `create table if not exists _migrations (
      name text primary key,
      applied_at timestamptz not null default now(),
      checksum text
    )`,
  );
  const names = (await readdir(migrationDirectory))
    .filter(
      (name) =>
        name.endsWith('.sql') && name >= fromInclusive && name < untilExclusive,
    )
    .sort();
  for (const name of names) {
    const sql = await readFile(`${migrationDirectory}/${name}`, 'utf8');
    const client: PoolClient = await target.connect();
    try {
      await client.query('begin');
      await client.query(sql);
      await client.query(
        'insert into _migrations(name, checksum) values ($1, $2)',
        [name, migrationChecksum(sql)],
      );
      await client.query('commit');
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
  }
}

async function columnsOf(target: Pool, boardId: string) {
  const result = await target.query<ColumnRow>(
    `select id, name, position::text as position, is_backlog, is_completion,
            archived_at is not null as archived
     from columns
     where board_id = $1
     order by archived_at is not null, position, id`,
    [boardId],
  );
  return result.rows;
}

async function tasksOf(target: Pool, boardId: string) {
  const result = await target.query<TaskRow>(
    `select id, column_id, assignee_id, title, position::text as position, updated_at
     from tasks
     where board_id = $1
     order by id`,
    [boardId],
  );
  return result.rows;
}

async function attachmentState(target: Pool, boardId: string) {
  const acknowledgements = await target.query<{
    task_id: string;
    user_id: string;
  }>(
    `select a.task_id, a.user_id
     from task_acknowledgements a
     join tasks t on t.id = a.task_id
     where t.board_id = $1
     order by a.task_id, a.user_id`,
    [boardId],
  );
  const comments = await target.query<{
    id: string;
    task_id: string;
    body: string;
  }>(
    `select c.id, c.task_id, c.body
     from task_comments c
     join tasks t on t.id = c.task_id
     where t.board_id = $1
     order by c.id`,
    [boardId],
  );
  const notifications = await target.query<{
    id: string;
    task_id: string;
    recipient_id: string;
    type: string;
  }>(
    `select id, task_id, recipient_id, type
     from notifications
     where board_id = $1
     order by id`,
    [boardId],
  );
  return {
    acknowledgements: acknowledgements.rows,
    comments: comments.rows,
    notifications: notifications.rows,
  };
}

database('duplicate backlog columns', () => {
  const pool = new Pool({ connectionString: databaseUrl });
  const schema = `backlog_merge_${crypto.randomUUID().replaceAll('-', '')}`;
  let repair!: Pool;
  const ids = {
    user: crypto.randomUUID(),
    department: crypto.randomUUID(),
    adoptBoard: crypto.randomUUID(),
    adoptBacklog: crypto.randomUUID(),
    adoptWork: crypto.randomUUID(),
    adoptTaskA: crypto.randomUUID(),
    adoptTaskB: crypto.randomUUID(),
    adoptComment: crypto.randomUUID(),
    adoptNotification: crypto.randomUUID(),
    dupBoard: crypto.randomUUID(),
    dupOld: crypto.randomUUID(),
    dupNew: crypto.randomUUID(),
    dupWork: crypto.randomUUID(),
    dupUnrelated: crypto.randomUUID(),
    dupStay: crypto.randomUUID(),
    dupMoveA: crypto.randomUUID(),
    dupMoveB: crypto.randomUUID(),
    dupComment: crypto.randomUUID(),
    dupNotification: crypto.randomUUID(),
    tieBoard: crypto.randomUUID(),
    tieFull: crypto.randomUUID(),
    tieThin: crypto.randomUUID(),
    tieTasks: Array.from({ length: 4 }, () => crypto.randomUUID()),
    sameBoard: crypto.randomUUID(),
    sameWork: crypto.randomUUID(),
    sameBacklog: crypto.randomUUID(),
    sameDone: crypto.randomUUID(),
    sameArchived: crypto.randomUUID(),
    sameTask: crypto.randomUUID(),
  };
  let afterSeed: ColumnRow[] = [];
  let mergedColumns: ColumnRow[] = [];
  let mergedTasks: TaskRow[] = [];
  let mergedAttachments: Awaited<ReturnType<typeof attachmentState>> = {
    acknowledgements: [],
    comments: [],
    notifications: [],
  };
  let tieColumns: ColumnRow[] = [];
  let tieTasks: TaskRow[] = [];
  let sameColumns: ColumnRow[] = [];
  let sameTasks: TaskRow[] = [];
  let sameBefore = '';
  let repairedState = '';
  let repeatedState = '';
  let rewrittenState = '';
  let rewrittenChecksum = '';

  beforeAll(async () => {
    await pool.query(`create schema "${schema}"`);
    repair = new Pool({
      connectionString: databaseUrl,
      options: `-c search_path=${schema},public`,
    });
    await applyMigrationFiles(repair, '0026_');
    await repair.query(
      `insert into users(id,email,password_hash,role)
       values ($1,$2,'hash','user')`,
      [ids.user, `${ids.user}@example.test`],
    );
    await repair.query(`insert into departments(id,name) values ($1,$2)`, [
      ids.department,
      `Отдел ${ids.department}`,
    ]);
    await repair.query(
      `insert into boards(id,name,department_id,created_by)
       values ($1,'Баги и доработки ЭЖОГ',$2,$3)`,
      [ids.adoptBoard, ids.department, ids.user],
    );
    await repair.query(
      `insert into board_members(board_id,user_id,role) values ($1,$2,'member')`,
      [ids.adoptBoard, ids.user],
    );
    await repair.query(
      `insert into columns(id,board_id,name,position,created_at) values
         ($1,$2,'Бэклог',1,'2024-05-01T00:00:00Z'),
         ($3,$2,'В работе',2,'2024-05-01T00:00:00Z')`,
      [ids.adoptBacklog, ids.adoptBoard, ids.adoptWork],
    );
    await repair.query(
      `insert into tasks(
         id,board_id,column_id,title,author_id,assignee_id,position,updated_at
       ) values
         ($1,$2,$3,'Первая',$4,$4,1,'2026-04-01T10:00:00Z'),
         ($5,$2,$3,'Вторая',$4,$4,2,'2026-04-01T10:00:00Z')`,
      [
        ids.adoptTaskA,
        ids.adoptBoard,
        ids.adoptBacklog,
        ids.user,
        ids.adoptTaskB,
      ],
    );
    await repair.query(
      `insert into task_acknowledgements(task_id,user_id) values ($1,$2)`,
      [ids.adoptTaskA, ids.user],
    );
    await repair.query(
      `insert into task_comments(id,task_id,author_id,body) values ($1,$2,$3,'Не потерять')`,
      [ids.adoptComment, ids.adoptTaskA, ids.user],
    );
    await repair.query(
      `insert into notifications(id,recipient_id,type,board_id,task_id,payload)
       values ($1,$2,'card.bulk_moved',$3,$4,'{"cards":[]}'::jsonb)`,
      [ids.adoptNotification, ids.user, ids.adoptBoard, ids.adoptTaskA],
    );

    await applyMigrationFiles(repair, '0027_', '0026_');
    afterSeed = await columnsOf(repair, ids.adoptBoard);

    await repair.query(
      `insert into boards(id,name,department_id,created_by) values
         ($1,'Обе колонки с задачами',$2,$3),
         ($4,'Одинаковый возраст',$2,$3),
         ($5,'Уже один бэклог',$2,$3)`,
      [ids.dupBoard, ids.department, ids.user, ids.tieBoard, ids.sameBoard],
    );
    await repair.query(
      `insert into board_members(board_id,user_id,role)
       values ($1,$2,'member'),($3,$2,'member'),($4,$2,'member')`,
      [ids.dupBoard, ids.user, ids.tieBoard, ids.sameBoard],
    );
    await repair.query(
      `insert into columns(
         id,board_id,name,position,is_backlog,is_completion,created_at,archived_at
       ) values
         ($1,$2,'Бэклог',1,true,false,'2026-12-01T00:00:00Z',null),
         ($3,$2,'В работе',2,false,false,'2024-02-01T00:00:00Z',null),
         ($4,$2,' Беклог ',3,false,false,'2024-01-01T00:00:00Z',null),
         ($5,$2,'Бэклог задач',4,false,false,'2024-03-01T00:00:00Z',null),
         ($6,$7,'Бэклог',1,true,false,'2026-06-01T00:00:00Z',null),
         ($8,$7,'BACKLOG',2,false,false,'2026-06-01T00:00:00Z',null),
         ($9,$10,'В работе',1,false,false,'2025-01-01T00:00:00Z',null),
         ($11,$10,'Бэклог',2,true,false,'2025-01-01T00:00:00Z',null),
         ($12,$10,'Готово',3,false,true,'2025-01-01T00:00:00Z',null),
         ($13,$10,'Бэклог',9,false,false,'2023-01-01T00:00:00Z',now())`,
      [
        ids.dupNew,
        ids.dupBoard,
        ids.dupWork,
        ids.dupOld,
        ids.dupUnrelated,
        ids.tieThin,
        ids.tieBoard,
        ids.tieFull,
        ids.sameWork,
        ids.sameBoard,
        ids.sameBacklog,
        ids.sameDone,
        ids.sameArchived,
      ],
    );
    await repair.query(
      `insert into tasks(
         id,board_id,column_id,title,author_id,assignee_id,position,updated_at
       ) values
         ($1,$2,$3,'Остаётся',$4,$4,1,'2026-04-01T10:00:00Z'),
         ($5,$2,$6,'Перенос А',$4,$4,1,'2026-04-02T10:00:00Z'),
         ($7,$2,$6,'Перенос Б',$4,$4,2,'2026-04-03T10:00:00Z'),
         ($8,$9,$10,'Полная 1',$4,$4,1,'2026-04-01T10:00:00Z'),
         ($11,$9,$10,'Полная 2',$4,$4,2,'2026-04-01T10:00:00Z'),
         ($12,$9,$10,'Полная 3',$4,$4,3,'2026-04-01T10:00:00Z'),
         ($13,$9,$14,'Тонкая',$4,$4,1,'2026-04-01T10:00:00Z'),
         ($15,$16,$17,'Как была',$4,$4,1,'2026-04-01T10:00:00Z')`,
      [
        ids.dupStay,
        ids.dupBoard,
        ids.dupOld,
        ids.user,
        ids.dupMoveA,
        ids.dupNew,
        ids.dupMoveB,
        ids.tieTasks[0],
        ids.tieBoard,
        ids.tieFull,
        ids.tieTasks[1],
        ids.tieTasks[2],
        ids.tieTasks[3],
        ids.tieThin,
        ids.sameTask,
        ids.sameBoard,
        ids.sameBacklog,
      ],
    );
    await repair.query(
      `insert into task_acknowledgements(task_id,user_id) values ($1,$2),($3,$2)`,
      [ids.dupMoveA, ids.user, ids.dupStay],
    );
    await repair.query(
      `insert into task_comments(id,task_id,author_id,body)
       values ($1,$2,$3,'Комментарий переносимой')`,
      [ids.dupComment, ids.dupMoveA, ids.user],
    );
    await repair.query(
      `insert into notifications(id,recipient_id,type,board_id,task_id,payload)
       values ($1,$2,'card.assigned',$3,$4,'{"kept":true}'::jsonb)`,
      [ids.dupNotification, ids.user, ids.dupBoard, ids.dupMoveA],
    );
    await repair.query('delete from board_members where board_id = $1', [
      ids.dupBoard,
    ]);
    sameBefore = JSON.stringify({
      columns: await columnsOf(repair, ids.sameBoard),
      tasks: await tasksOf(repair, ids.sameBoard),
    });

    await runMigrations(repair);
    mergedColumns = await columnsOf(repair, ids.dupBoard);
    mergedTasks = await tasksOf(repair, ids.dupBoard);
    mergedAttachments = await attachmentState(repair, ids.dupBoard);
    tieColumns = await columnsOf(repair, ids.tieBoard);
    tieTasks = await tasksOf(repair, ids.tieBoard);
    sameColumns = await columnsOf(repair, ids.sameBoard);
    sameTasks = await tasksOf(repair, ids.sameBoard);
    repairedState = JSON.stringify({
      adopt: {
        columns: await columnsOf(repair, ids.adoptBoard),
        tasks: await tasksOf(repair, ids.adoptBoard),
        attachments: await attachmentState(repair, ids.adoptBoard),
      },
      mergedColumns,
      mergedTasks,
      mergedAttachments,
      tieColumns,
      tieTasks,
      sameColumns,
      sameTasks,
    });

    await repair.query(
      `delete from _migrations where name = '0027_merge_duplicate_backlog.sql'`,
    );
    await runMigrations(repair);
    repeatedState = JSON.stringify({
      adopt: {
        columns: await columnsOf(repair, ids.adoptBoard),
        tasks: await tasksOf(repair, ids.adoptBoard),
        attachments: await attachmentState(repair, ids.adoptBoard),
      },
      mergedColumns: await columnsOf(repair, ids.dupBoard),
      mergedTasks: await tasksOf(repair, ids.dupBoard),
      mergedAttachments: await attachmentState(repair, ids.dupBoard),
      tieColumns: await columnsOf(repair, ids.tieBoard),
      tieTasks: await tasksOf(repair, ids.tieBoard),
      sameColumns: await columnsOf(repair, ids.sameBoard),
      sameTasks: await tasksOf(repair, ids.sameBoard),
    });

    const shipped = shippedMigrationRewrites['0026_backlog_awareness.sql']!;
    await repair.query(
      `update _migrations set checksum = $1 where name = '0026_backlog_awareness.sql'`,
      [shipped],
    );
    await runMigrations(repair);
    const checksum = await repair.query<{ checksum: string }>(
      `select checksum from _migrations where name = '0026_backlog_awareness.sql'`,
    );
    rewrittenChecksum = checksum.rows[0]?.checksum ?? '';
    rewrittenState = JSON.stringify({
      adopt: {
        columns: await columnsOf(repair, ids.adoptBoard),
        tasks: await tasksOf(repair, ids.adoptBoard),
        attachments: await attachmentState(repair, ids.adoptBoard),
      },
      mergedColumns: await columnsOf(repair, ids.dupBoard),
      mergedTasks: await tasksOf(repair, ids.dupBoard),
      mergedAttachments: await attachmentState(repair, ids.dupBoard),
      tieColumns: await columnsOf(repair, ids.tieBoard),
      tieTasks: await tasksOf(repair, ids.tieBoard),
      sameColumns: await columnsOf(repair, ids.sameBoard),
      sameTasks: await tasksOf(repair, ids.sameBoard),
    });
  });

  afterAll(async () => {
    await repair?.end();
    await pool.query(`drop schema if exists "${schema}" cascade`);
    await pool.end();
  });

  it('keeps the same task ids when an existing backlog column is repaired', async () => {
    const titles = await repair.query<{
      yo: boolean;
      ye: boolean;
      en: boolean;
      longer: boolean;
      other: boolean;
    }>(
      `select kanban_is_backlog_title('Бэклог') as yo,
              kanban_is_backlog_title('  Беклог  ') as ye,
              kanban_is_backlog_title('BACKLOG') as en,
              kanban_is_backlog_title('Бэклог задач') as longer,
              kanban_is_backlog_title('Спринт') as other`,
    );
    expect(titles.rows[0]).toEqual({
      yo: true,
      ye: true,
      en: true,
      longer: false,
      other: false,
    });
    expect(afterSeed).toEqual([
      {
        id: ids.adoptBacklog,
        name: 'Бэклог',
        position: '1',
        is_backlog: true,
        is_completion: false,
        archived: false,
      },
      {
        id: ids.adoptWork,
        name: 'В работе',
        position: '2',
        is_backlog: false,
        is_completion: false,
        archived: false,
      },
    ]);

    const columns = await columnsOf(repair, ids.adoptBoard);
    const tasks = await tasksOf(repair, ids.adoptBoard);
    const attachments = await attachmentState(repair, ids.adoptBoard);
    expect(columns.filter((column) => column.is_backlog)).toEqual([columns[0]]);
    expect(columns).toEqual(afterSeed);
    expect(tasks.map((task) => task.id).sort()).toEqual(
      [ids.adoptTaskA, ids.adoptTaskB].sort(),
    );
    expect(tasks.every((task) => task.column_id === ids.adoptBacklog)).toBe(
      true,
    );
    expect(tasks.map((task) => task.updated_at.toISOString())).toEqual([
      '2026-04-01T10:00:00.000Z',
      '2026-04-01T10:00:00.000Z',
    ]);
    expect(attachments).toEqual({
      acknowledgements: [{ task_id: ids.adoptTaskA, user_id: ids.user }],
      comments: [
        {
          id: ids.adoptComment,
          task_id: ids.adoptTaskA,
          body: 'Не потерять',
        },
      ],
      notifications: [
        {
          id: ids.adoptNotification,
          task_id: ids.adoptTaskA,
          recipient_id: ids.user,
          type: 'card.bulk_moved',
        },
      ],
    });
  });

  it('keeps every task id when both backlog columns contain tasks', () => {
    expect(mergedColumns).toEqual([
      {
        id: ids.dupOld,
        name: ' Беклог ',
        position: '1',
        is_backlog: true,
        is_completion: false,
        archived: false,
      },
      {
        id: ids.dupWork,
        name: 'В работе',
        position: '2',
        is_backlog: false,
        is_completion: false,
        archived: false,
      },
      {
        id: ids.dupUnrelated,
        name: 'Бэклог задач',
        position: '3',
        is_backlog: false,
        is_completion: false,
        archived: false,
      },
    ]);
    expect(mergedTasks.map((task) => task.id).sort()).toEqual(
      [ids.dupStay, ids.dupMoveA, ids.dupMoveB].sort(),
    );
    expect(mergedTasks.every((task) => task.column_id === ids.dupOld)).toBe(
      true,
    );
    expect(mergedTasks.find((task) => task.id === ids.dupStay)?.position).toBe(
      '1',
    );
    expect(
      mergedTasks
        .find((task) => task.id === ids.dupMoveA)
        ?.updated_at.toISOString(),
    ).toBe('2026-04-02T10:00:00.000Z');
    expect(mergedTasks.every((task) => task.assignee_id === ids.user)).toBe(
      true,
    );
    expect(mergedAttachments).toEqual({
      acknowledgements: [
        { task_id: ids.dupMoveA, user_id: ids.user },
        { task_id: ids.dupStay, user_id: ids.user },
      ].sort((left, right) => left.task_id.localeCompare(right.task_id)),
      comments: [
        {
          id: ids.dupComment,
          task_id: ids.dupMoveA,
          body: 'Комментарий переносимой',
        },
      ],
      notifications: [
        {
          id: ids.dupNotification,
          task_id: ids.dupMoveA,
          recipient_id: ids.user,
          type: 'card.assigned',
        },
      ],
    });

    expect(tieColumns).toEqual([
      {
        id: ids.tieFull,
        name: 'BACKLOG',
        position: '1',
        is_backlog: true,
        is_completion: false,
        archived: false,
      },
    ]);
    expect(tieTasks.map((task) => task.id).sort()).toEqual(
      [...ids.tieTasks].sort(),
    );
    expect(tieTasks.every((task) => task.column_id === ids.tieFull)).toBe(true);
  });

  it('does not change a board that already has only the required backlog', () => {
    expect(JSON.stringify({ columns: sameColumns, tasks: sameTasks })).toBe(
      sameBefore,
    );
    expect(sameColumns).toEqual([
      {
        id: ids.sameWork,
        name: 'В работе',
        position: '1',
        is_backlog: false,
        is_completion: false,
        archived: false,
      },
      {
        id: ids.sameBacklog,
        name: 'Бэклог',
        position: '2',
        is_backlog: true,
        is_completion: false,
        archived: false,
      },
      {
        id: ids.sameDone,
        name: 'Готово',
        position: '3',
        is_backlog: false,
        is_completion: true,
        archived: false,
      },
      {
        id: ids.sameArchived,
        name: 'Бэклог',
        position: '9',
        is_backlog: false,
        is_completion: false,
        archived: true,
      },
    ]);
    expect(sameTasks).toMatchObject([
      { id: ids.sameTask, column_id: ids.sameBacklog, assignee_id: ids.user },
    ]);
    expect(repairedState).toBe(repeatedState);
    expect(rewrittenState).toBe(repairedState);
    expect(rewrittenChecksum).toBeTruthy();
    expect(rewrittenChecksum).not.toBe(
      shippedMigrationRewrites['0026_backlog_awareness.sql'],
    );
  });
});
