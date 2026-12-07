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

-- Every board receives a required backlog column at the front.
-- Existing tasks keep their column_id; only column positions shift.
UPDATE columns
SET position = position + 1;

INSERT INTO columns (id, board_id, name, position, is_backlog, is_completion)
SELECT gen_random_uuid(), boards.id, 'Бэклог', 1, true, false
FROM boards
WHERE NOT EXISTS (
  SELECT 1
  FROM columns
  WHERE columns.board_id = boards.id
    AND columns.is_backlog
    AND columns.archived_at IS NULL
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
