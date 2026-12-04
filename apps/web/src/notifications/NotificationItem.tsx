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
import type { NotificationGroup, NotificationType } from './types';

function TypeIcon({ type }: { type: NotificationType }) {
  if (type === 'comment.mentioned') return <MessageCircle size={18} />;
  if (type === 'card.bulk_moved') return <ArrowRight size={18} />;
  return <UsersRound size={18} />;
}

function bulkCards(group: NotificationGroup) {
  return group.notifications.flatMap((item) => item.payload.cards ?? []);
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
  const cards = bulkCards(group);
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
          {cards.map((card) => (
            <li key={card.id}>
              <button type="button" onClick={() => open(card.actionUrl)}>
                <strong>{card.title}</strong>
                {card.fromColumn && card.toColumn && (
                  <span>
                    {card.fromColumn} → {card.toColumn}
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
