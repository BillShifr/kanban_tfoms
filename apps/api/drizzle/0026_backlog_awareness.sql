ALTER TABLE columns
  ADD COLUMN is_backlog boolean NOT NULL DEFAULT false;

ALTER TABLE columns
  ADD CONSTRAINT columns_archived_not_backlog
  CHECK (archived_at IS NULL OR NOT is_backlog);

ALTER TABLE columns
  ADD CONSTRAINT columns_backlog_not_completion
  CHECK (NOT (is_backlog AND is_completion));

CREATE UNIQUE INDEX columns_one_active_backlog_idx
  ON columns (board_id)
  WHERE archived_at IS NULL AND is_backlog;

-- Case-fold without depending on the database locale: lower() covers ASCII,
-- and translate covers Cyrillic when the locale leaves it unchanged.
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

-- Keep a column that is already the backlog. Mark the oldest active column
-- titled бэклог / беклог / backlog instead of inserting a second one.
-- A completion column is used only when the board has no other match.
WITH ranked AS (
  SELECT
    columns.id,
    row_number() OVER (
      PARTITION BY columns.board_id
      ORDER BY columns.is_completion, columns.created_at, columns.id
    ) AS rank
  FROM columns
  WHERE columns.archived_at IS NULL
    AND kanban_is_backlog_title(columns.name)
    AND NOT EXISTS (
      SELECT 1
      FROM columns existing
      WHERE existing.board_id = columns.board_id
        AND existing.archived_at IS NULL
        AND existing.is_backlog
    )
)
UPDATE columns
SET is_backlog = true,
    is_completion = false
FROM ranked
WHERE columns.id = ranked.id
  AND ranked.rank = 1;

-- Boards that still have neither the flag nor a matching title get one new
-- column at the front. Boards that already have a backlog are not shifted.
UPDATE columns
SET position = position + 1
WHERE board_id IN (
  SELECT boards.id
  FROM boards
  WHERE NOT EXISTS (
    SELECT 1
    FROM columns
    WHERE columns.board_id = boards.id
      AND columns.archived_at IS NULL
      AND (
        columns.is_backlog
        OR kanban_is_backlog_title(columns.name)
      )
  )
);

INSERT INTO columns (id, board_id, name, position, is_backlog, is_completion)
SELECT gen_random_uuid(), boards.id, 'Бэклог', 1, true, false
FROM boards
WHERE NOT EXISTS (
  SELECT 1
  FROM columns
  WHERE columns.board_id = boards.id
    AND columns.archived_at IS NULL
    AND (
      columns.is_backlog
      OR kanban_is_backlog_title(columns.name)
    )
);

ALTER TABLE notifications DROP CONSTRAINT notifications_type_check;

ALTER TABLE notifications
  ADD CONSTRAINT notifications_type_check CHECK (
    type IN (
      'board.member_added',
      'comment.mentioned',
      'card.bulk_moved',
      'card.created',
      'card.assigned'
    )
  );
