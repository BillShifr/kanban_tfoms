import { ActionIcon, Indicator } from '@mantine/core';
import { Bell } from 'lucide-react';
import { unreadBellLabel } from './copy';

export function NotificationBell({
  count,
  pulsing,
  opened,
  onClick,
}: {
  count: number;
  pulsing: boolean;
  opened: boolean;
  onClick: () => void;
}) {
  return (
    <Indicator
      className={`notification-bell${pulsing ? ' is-pulsing' : ''}`}
      label={count > 99 ? '99+' : count}
      size={16}
      color="red"
      disabled={count === 0}
      offset={4}
      inline
      data-testid="notification-unread"
    >
      <ActionIcon
        variant="subtle"
        color="gray"
        size="lg"
        aria-label={unreadBellLabel(count)}
        aria-expanded={opened}
        aria-haspopup="dialog"
        data-testid="notification-bell"
        onClick={onClick}
      >
        <Bell size={20} />
      </ActionIcon>
    </Indicator>
  );
}
