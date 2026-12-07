-- 0026, as it first shipped, inserted a required «Бэклог» for every board
-- that did not already have is_backlog. Boards that already had a column
-- titled Бэклог / Беклог / Backlog therefore showed two columns. This repair
-- collapses those columns. It is idempotent: a second run does not insert
-- another backlog when one already exists by that title or by is_backlog,
-- and it does not rewrite a board that already has a single backlog column.
--
-- Tasks stay. Only column_id changes, and only for tasks that sat in a
-- duplicate that is about to be removed. Acknowledgements, notifications,
-- comments, and assignees stay on the same task ids. A column that still
-- has tasks is never deleted.
--
-- The first legal column position is 1 (columns.position must be > 0).
-- After a merge the survivor is that first column.

CREATE OR REPLACE FUNCTION kanban_is_backlog_title(title text)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT translate(
    lower(btrim(title)),
    'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ',
    'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'
  ) IN ('бэклог', 'беклог', 'backlog')
$$;

CREATE TEMP TABLE backlog_merge_candidates ON COMMIT DROP AS
SELECT
  c.id,
  c.board_id,
  c.created_at,
  c.is_backlog,
  (SELECT count(*)::integer FROM tasks t WHERE t.column_id = c.id) AS task_count
FROM columns c
WHERE c.archived_at IS NULL
  AND (c.is_backlog OR kanban_is_backlog_title(c.name));

-- Survivor: the pre-existing column when the newer is_backlog column is the
-- one inserted by the shipped 0026. If every candidate has the same
-- created_at, keep the column that already holds more tasks.
CREATE TEMP TABLE backlog_merge_survivors ON COMMIT DROP AS
SELECT DISTINCT ON (c.board_id)
  c.board_id,
  c.id AS survivor_id
FROM backlog_merge_candidates c
JOIN (
  SELECT
    board_id,
    min(created_at) AS oldest_created_at,
    count(DISTINCT created_at) AS distinct_ages
  FROM backlog_merge_candidates
  GROUP BY board_id
) ages ON ages.board_id = c.board_id
ORDER BY
  c.board_id,
  CASE
    WHEN c.is_backlog
      AND ages.distinct_ages > 1
      AND c.created_at > ages.oldest_created_at
    THEN 1
    ELSE 0
  END,
  CASE
    WHEN ages.distinct_ages = 1 THEN c.task_count
    ELSE 0
  END DESC,
  c.created_at,
  CASE WHEN c.is_backlog THEN 0 ELSE 1 END,
  c.id;

-- Skip the task update entirely when every duplicate is empty, so a revoked
-- assignee cannot block the repair and task rows are not rewritten at all.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM tasks t
    JOIN backlog_merge_candidates c ON c.id = t.column_id
    JOIN backlog_merge_survivors s ON s.board_id = c.board_id
    WHERE c.id <> s.survivor_id
  ) THEN
    ALTER TABLE tasks DISABLE TRIGGER tasks_validate_board_links_and_membership;
    UPDATE tasks t
    SET column_id = s.survivor_id
    FROM backlog_merge_candidates c
    JOIN backlog_merge_survivors s ON s.board_id = c.board_id
    WHERE t.column_id = c.id
      AND c.id <> s.survivor_id;
    ALTER TABLE tasks ENABLE TRIGGER tasks_validate_board_links_and_membership;
  END IF;
END $$;

UPDATE columns c
SET is_backlog = false
FROM backlog_merge_survivors s
WHERE c.board_id = s.board_id
  AND c.id <> s.survivor_id
  AND c.is_backlog
  AND c.archived_at IS NULL;

UPDATE columns c
SET is_backlog = true,
    is_completion = false
FROM backlog_merge_survivors s
WHERE c.id = s.survivor_id
  AND (NOT c.is_backlog OR c.is_completion);

DELETE FROM columns c
USING backlog_merge_candidates cand, backlog_merge_survivors s
WHERE c.id = cand.id
  AND cand.board_id = s.board_id
  AND cand.id <> s.survivor_id
  AND NOT EXISTS (SELECT 1 FROM tasks t WHERE t.column_id = c.id);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM columns c
    JOIN backlog_merge_candidates cand ON cand.id = c.id
    JOIN backlog_merge_survivors s ON s.board_id = cand.board_id
    WHERE cand.id <> s.survivor_id
  ) THEN
    RAISE EXCEPTION 'duplicate backlog column still has tasks and was not deleted';
  END IF;
END $$;

UPDATE columns c
SET position = c.position + 1000000
WHERE c.archived_at IS NULL
  AND c.board_id IN (
    SELECT board_id
    FROM backlog_merge_candidates
    GROUP BY board_id
    HAVING count(*) > 1
  );

UPDATE columns c
SET position = ranked.new_position
FROM (
  SELECT
    c2.id,
    row_number() OVER (
      PARTITION BY c2.board_id
      ORDER BY
        CASE WHEN c2.id = s.survivor_id THEN 0 ELSE 1 END,
        c2.position,
        c2.id
    )::numeric AS new_position
  FROM columns c2
  JOIN backlog_merge_survivors s ON s.board_id = c2.board_id
  WHERE c2.archived_at IS NULL
    AND c2.board_id IN (
      SELECT board_id
      FROM backlog_merge_candidates
      GROUP BY board_id
      HAVING count(*) > 1
    )
) ranked
WHERE c.id = ranked.id;

-- A board with no backlog yet receives one. A title match or is_backlog
-- column already counted above, so this cannot create a second backlog.
UPDATE columns
SET position = position + 1
WHERE board_id IN (
  SELECT b.id
  FROM boards b
  WHERE NOT EXISTS (
    SELECT 1
    FROM columns c
    WHERE c.board_id = b.id
      AND c.archived_at IS NULL
      AND (c.is_backlog OR kanban_is_backlog_title(c.name))
  )
);

INSERT INTO columns (id, board_id, name, position, is_backlog, is_completion)
SELECT gen_random_uuid(), b.id, 'Бэклог', 1, true, false
FROM boards b
WHERE NOT EXISTS (
  SELECT 1
  FROM columns c
  WHERE c.board_id = b.id
    AND c.archived_at IS NULL
    AND (c.is_backlog OR kanban_is_backlog_title(c.name))
);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM boards b
    LEFT JOIN columns c
      ON c.board_id = b.id
     AND c.archived_at IS NULL
     AND c.is_backlog
    GROUP BY b.id
    HAVING count(c.id) <> 1
  ) THEN
    RAISE EXCEPTION 'every board must have exactly one active backlog column';
  END IF;
END $$;
