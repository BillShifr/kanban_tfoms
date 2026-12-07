import { Button, Drawer, Stack, Tabs, Text } from '@mantine/core';
import { Bell } from 'lucide-react';
import { NotificationItem } from './NotificationItem';
import { filterNotificationGroups } from './group';
import { groupByDate } from './time';
import type { NotificationGroup, NotificationTab } from './types';

export function NotificationDrawer({
  opened,
  onClose,
  groups,
  tab,
  onTabChange,
  onMarkAllRead,
  unreadCount,
  loading,
  error,
  now,
  onOpen,
  onMarkRead,
  onSeen,
}: {
  opened: boolean;
  onClose: () => void;
  groups: NotificationGroup[];
  tab: NotificationTab;
  onTabChange: (tab: NotificationTab) => void;
  onMarkAllRead: () => void;
  unreadCount: number;
  loading: boolean;
  error: boolean;
  now: Date;
  onOpen: (url: string) => void;
  onMarkRead: (ids: string[]) => void;
  onSeen: (notificationId: string) => Promise<void>;
}) {
  const visible = filterNotificationGroups(groups, tab);
  const sections = groupByDate(visible, now);
  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="right"
      size={400}
      lockScroll={false}
      withOverlay={false}
      trapFocus
      closeOnClickOutside
      closeOnEscape
      returnFocus
      shadow="md"
      transitionProps={{
        duration: 180,
        transition: 'slide-left',
        timingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      closeButtonProps={{ 'aria-label': 'Закрыть уведомления' }}
      classNames={{
        content: 'notification-drawer',
        header: 'notification-drawer-header',
        body: 'notification-drawer-body',
        title: 'notification-drawer-title',
      }}
      data-testid="notification-drawer"
      title={
        <div className="notification-drawer-heading">
          <strong>Уведомления</strong>
          <Button
            variant="subtle"
            size="compact-sm"
            disabled={unreadCount === 0}
            data-testid="notification-mark-all"
            onClick={onMarkAllRead}
          >
            Прочитать все
          </Button>
        </div>
      }
    >
      <Tabs
        value={tab}
        onChange={(value) => {
          if (value === 'all' || value === 'unread' || value === 'mentions')
            onTabChange(value);
        }}
      >
        <Tabs.List grow>
          <Tabs.Tab value="all" data-testid="notification-tab-all">
            Все
          </Tabs.Tab>
          <Tabs.Tab value="unread" data-testid="notification-tab-unread">
            Непрочитанные
          </Tabs.Tab>
          <Tabs.Tab value="mentions" data-testid="notification-tab-mentions">
            Упоминания
          </Tabs.Tab>
        </Tabs.List>
      </Tabs>
      {loading ? (
        <Text c="dimmed" size="sm">
          Загрузка…
        </Text>
      ) : error ? (
        <Text c="red" role="alert">
          Не удалось загрузить уведомления
        </Text>
      ) : visible.length === 0 ? (
        <div
          className="empty-state notification-empty"
          data-testid="notification-empty"
        >
          <Bell size={28} />
          <span>У вас пока нет уведомлений</span>
        </div>
      ) : (
        <Stack gap="md" className="notification-sections">
          {sections.map((section) => (
            <section key={section.bucket} aria-label={section.label}>
              <Text className="notification-date" size="xs" c="dimmed" fw={700}>
                {section.label}
              </Text>
              <Stack gap="xs">
                {section.groups.map((group) => (
                  <NotificationItem
                    key={group.id}
                    group={group}
                    now={now}
                    onOpen={onOpen}
                    onMarkRead={onMarkRead}
                    onSeen={onSeen}
                  />
                ))}
              </Stack>
            </section>
          ))}
        </Stack>
      )}
    </Drawer>
  );
}
