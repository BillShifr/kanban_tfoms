import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { NotificationBell } from './NotificationBell';
import { NotificationDrawer } from './NotificationDrawer';
import { ToastProvider, toastFromGroup, useToastPush } from './ToastProvider';
import { notificationKeys, useNotifications } from './client';
import {
  acknowledgeAnnounced,
  markNotificationsRead,
  peekPendingAnnounceIds,
} from './feed';
import { groupNotifications, unreadGroupCount } from './group';
import {
  selectInAppNotifications,
  useNotificationPreferences,
} from './preferences';
import type { NotificationTab, NotificationWorkspaceTarget } from './types';

function NotificationInbox({
  workspace,
  opened,
  onOpenedChange,
  onNavigate,
}: {
  workspace: NotificationWorkspaceTarget | null;
  opened: boolean;
  onOpenedChange: (opened: boolean) => void;
  onNavigate: (url: string) => void;
}) {
  const queryClient = useQueryClient();
  const pushToast = useToastPush();
  const { preferences } = useNotificationPreferences();
  const notifications = useNotifications(workspace);
  const [tab, setTab] = useState<NotificationTab>('all');
  const [now, setNow] = useState(() => new Date());
  const [pulsing, setPulsing] = useState(false);
  const items = notifications.data ?? [];
  const groups = groupNotifications(
    selectInAppNotifications(items, preferences),
  );
  const unread = unreadGroupCount(groups);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!notifications.data) return;
    const pending = peekPendingAnnounceIds();
    const ready = pending.filter((id) =>
      notifications.data.some((item) => item.id === id),
    );
    if (!ready.length) return;
    acknowledgeAnnounced(ready);
    const fresh = notifications.data.filter((item) => ready.includes(item.id));
    const arrived = groupNotifications(
      selectInAppNotifications(fresh, preferences),
    );
    if (!arrived.length) return;
    for (const group of arrived) pushToast(toastFromGroup(group));
    setPulsing(false);
    const frame = window.requestAnimationFrame(() => setPulsing(true));
    const stop = window.setTimeout(() => setPulsing(false), 700);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(stop);
    };
  }, [notifications.data, preferences, pushToast]);

  const sync = (next: ReturnType<typeof markNotificationsRead>) => {
    queryClient.setQueryData(notificationKeys.all, next);
  };

  return (
    <>
      <NotificationBell
        count={unread}
        pulsing={pulsing}
        opened={opened}
        onClick={() => onOpenedChange(!opened)}
      />
      <NotificationDrawer
        opened={opened}
        onClose={() => onOpenedChange(false)}
        groups={groups}
        tab={tab}
        onTabChange={setTab}
        onMarkAllRead={() => sync(markNotificationsRead('all'))}
        unreadCount={unread}
        loading={notifications.isLoading && !notifications.data}
        now={now}
        onOpen={onNavigate}
        onMarkRead={(ids) => sync(markNotificationsRead(new Set(ids)))}
      />
    </>
  );
}

export function NotificationCenter({
  workspace,
  onNavigate,
}: {
  workspace: NotificationWorkspaceTarget | null;
  onNavigate: (url: string) => void;
}) {
  const [opened, setOpened] = useState(false);
  const navigate = (url: string) => {
    setOpened(false);
    onNavigate(url);
  };
  return (
    <ToastProvider onNavigate={navigate}>
      <NotificationInbox
        workspace={workspace}
        opened={opened}
        onOpenedChange={setOpened}
        onNavigate={navigate}
      />
    </ToastProvider>
  );
}
