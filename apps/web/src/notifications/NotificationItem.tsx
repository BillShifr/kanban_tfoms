import { Avatar, Paper, Text } from '@mantine/core';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  UsersRound,
} from 'lucide-react';
import { useState } from 'react';
import { initials } from './copy';
import { formatNotificationTime } from './time';
import type {
  Notification,
  NotificationGroup,
  NotificationType,
} from './types';

function TypeIcon({ type }: { type: NotificationType }) {
  if (type === 'comment.mentioned') return <MessageCircle size={18} />;
  if (type === 'card.moved') return <ArrowRight size={18} />;
  return <UsersRound size={18} />;
}

function cardLabel(item: Notification) {
  if (item.payload.cardTitle) return item.payload.cardTitle;
  return item.target.kind === 'card' ? item.target.title : item.target.name;
}

export function NotificationItem({
  group,
  now,
  onOpen,
  onMarkRead,
}: {
  group: NotificationGroup;
  now: Date;
  onOpen: (url: string) => void;
  onMarkRead: (ids: string[]) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const actor = group.notifications.find((item) => item.actor)?.actor;
  const open = (url: string) => {
    onMarkRead(group.notifications.map((item) => item.id));
    onOpen(url);
  };
  return (
    <Paper
      radius="md"
      className="notification-item"
      data-unread={group.isRead ? 'false' : 'true'}
      data-testid="notification-item"
      data-type={group.type}
    >
      <button
        type="button"
        className="notification-item-main"
        onClick={() => open(group.actionUrl)}
      >
        {actor ? (
          <Avatar
            radius="xl"
            size={36}
            color="blue"
            variant="light"
            src={actor.avatarUrl || undefined}
          >
            {initials(actor.name)}
          </Avatar>
        ) : (
          <span className="notification-type-icon" aria-hidden="true">
            <TypeIcon type={group.type} />
          </span>
        )}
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
      {group.expandable && expanded && (
        <ul
          className="notification-bulk-list"
          data-testid="notification-bulk-list"
        >
          {group.notifications.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => open(item.actionUrl)}>
                <strong>{cardLabel(item)}</strong>
                {item.payload.fromColumn && item.payload.toColumn && (
                  <span>
                    {item.payload.fromColumn} → {item.payload.toColumn}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Paper>
  );
}
