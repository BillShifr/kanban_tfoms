CREATE TABLE notifications (
  id uuid PRIMARY KEY,
  recipient_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  board_id uuid REFERENCES boards(id) ON DELETE CASCADE,
  task_id uuid REFERENCES tasks(id) ON DELETE CASCADE,
  comment_id uuid REFERENCES task_comments(id) ON DELETE CASCADE,
  payload jsonb NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notifications_type_check CHECK (
    type IN ('board.member_added', 'comment.mentioned', 'card.bulk_moved')
  ),
  CONSTRAINT notifications_payload_object CHECK (jsonb_typeof(payload) = 'object')
);

CREATE INDEX notifications_recipient_created_idx
  ON notifications (recipient_id, created_at DESC, id DESC);

CREATE INDEX notifications_recipient_unread_idx
  ON notifications (recipient_id, created_at DESC)
  WHERE read_at IS NULL;
