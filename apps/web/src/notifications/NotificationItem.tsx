import { Paper, Text } from '@mantine/core';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Eye,
  Inbox,
  MessageCircle,
  UserCheck,
  UsersRound,
} from 'lucide-react';
import { useState } from 'react';
import { formatNotificationTime } from './time';
import type {
  Notification,
  NotificationGroup,
  NotificationType,
} from './types';

function TypeIcon({ type }: { type: NotificationType }) {
  if (type === 'comment.mentioned') return <MessageCircle size={18} />;
  if (type === 'card.bulk_moved') return <ArrowRight size={18} />;
  if (type === 'card.created') return <Inbox size={18} />;
  if (type === 'card.assigned') return <UserCheck size={18} />;
  return <UsersRound size={18} />;
}

function cardTitle(item: Notification) {
  if (item.target.kind === 'card') return item.target.title;
  return item.payload.cardTitle ?? 'Задача';
}

type ListEntry = {
  key: string;
  title: string;
  detail: string | null;
  actionUrl: string;
  notificationId: string | null;
  seen: boolean;
};

function listEntries(group: NotificationGroup): ListEntry[] {
  if (group.type === 'card.bulk_moved') {
    return (group.notifications[0]?.payload.cards ?? []).map((card) => ({
      key: card.id,
      title: card.title,
      detail:
        card.fromColumn && card.toColumn
          ? `${card.fromColumn} → ${card.toColumn}`
          : null,
      actionUrl: card.actionUrl,
      notificationId: null,
      seen: false,
    }));
  }
  if (group.type !== 'card.created' || group.notifications.length < 2)
    return [];
  return group.notifications.map((item) => ({
    key: item.id,
    title: cardTitle(item),
    detail: null,
    actionUrl: item.actionUrl,
    notificationId: item.id,
    seen: Boolean(item.seen),
  }));
}

function SeenButton({
  title,
  seen,
  busy,
  onClick,
}: {
  title: string;
  seen: boolean;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="notification-seen"
      data-seen={seen ? 'true' : 'false'}
      data-testid="notification-seen"
      aria-pressed={seen}
      aria-label={
        seen
          ? `Задача «${title}» уже отмечена как просмотренная`
          : `Увидел задачу «${title}»`
      }
      disabled={busy}
      onClick={onClick}
    >
      <Eye size={16} />
      <span>Увидел</span>
    </button>
  );
}

export function NotificationItem({
  group,
  now,
  onOpen,
  onMarkRead,
  onSeen,
}: {
  group: NotificationGroup;
  now: Date;
  onOpen: (url: string) => void;
  onMarkRead: (ids: string[]) => void;
  onSeen: (notificationId: string) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const entries = listEntries(group);
  const single = group.notifications[0];
  const singleTask =
    single &&
    (group.type === 'card.created' || group.type === 'card.assigned') &&
    !group.expandable
      ? single
      : null;
  const open = (url: string) => {
    onMarkRead(group.notifications.map((item) => item.id));
    onOpen(url);
  };
  const see = async (notificationId: string) => {
    setBusyId(notificationId);
    setError('');
    try {
      await onSeen(notificationId);
    } catch {
      setError('Не удалось сохранить отметку');
    } finally {
      setBusyId(null);
    }
  };
  return (
    <Paper
      radius="md"
      className="notification-item"
      data-unread={group.isRead ? 'false' : 'true'}
      data-testid="notification-item"
      data-type={group.type}
    >
      <div className="notification-item-row">
        <button
          type="button"
          className="notification-item-main"
          onClick={() => open(group.actionUrl)}
        >
          <span
            className="notification-type-icon"
            data-type={group.type}
            aria-hidden="true"
          >
            <TypeIcon type={group.type} />
          </span>
          <span className="notification-copy">
            <strong>{group.title}</strong>
            {group.actorsLabel && (
              <Text component="span" size="xs" c="dimmed">
                {group.actorsLabel}
              </Text>
            )}
            <Text component="span" size="xs" c="dimmed">
              {formatNotificationTime(group.createdAt, now)}
            </Text>
          </span>
          {!group.isRead && (
            <span className="notification-unread-dot" aria-hidden="true" />
          )}
        </button>
        {singleTask && (
          <SeenButton
            title={cardTitle(singleTask)}
            seen={Boolean(singleTask.seen)}
            busy={busyId === singleTask.id}
            onClick={() => void see(singleTask.id)}
          />
        )}
        {group.expandable && (
          <button
            type="button"
            className="notification-expand"
            aria-expanded={expanded}
            aria-label={
              expanded ? 'Свернуть список карточек' : 'Показать список карточек'
            }
            data-testid="notification-expand"
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        )}
      </div>
      {group.expandable && expanded && (
        <ul
          className="notification-bulk-list"
          data-testid="notification-bulk-list"
        >
          {entries.map((entry) => (
            <li key={entry.key}>
              <button
                type="button"
                className="notification-bulk-open"
                onClick={() => open(entry.actionUrl)}
              >
                <strong>{entry.title}</strong>
                {entry.detail && <span>{entry.detail}</span>}
              </button>
              {entry.notificationId && (
                <SeenButton
                  title={entry.title}
                  seen={entry.seen}
                  busy={busyId === entry.notificationId}
                  onClick={() => void see(entry.notificationId!)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <span className="notification-seen-error" role="alert">
          {error}
        </span>
      )}
    </Paper>
  );
}
