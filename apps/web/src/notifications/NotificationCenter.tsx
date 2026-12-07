import { useEffect, useRef, useState } from 'react';
import { NotificationBell } from './NotificationBell';
import { NotificationDrawer } from './NotificationDrawer';
import { ToastProvider, toastFromGroup, useToastPush } from './ToastProvider';
import {
  useNotificationRead,
  useNotificationSeen,
  useNotifications,
} from './client';
import { groupNotifications, unreadGroupCount } from './group';
import {
  selectInAppNotifications,
  useNotificationPreferences,
} from './preferences';
import type { NotificationTab } from './types';

function NotificationInbox({
  opened,
  onOpenedChange,
  onNavigate,
}: {
  opened: boolean;
  onOpenedChange: (opened: boolean) => void;
  onNavigate: (url: string) => void;
}) {
  const pushToast = useToastPush();
  const { preferences } = useNotificationPreferences();
  const notifications = useNotifications();
  const { markRead, markAllRead } = useNotificationRead();
  const { markSeen } = useNotificationSeen();
  const [tab, setTab] = useState<NotificationTab>('all');
  const [now, setNow] = useState(() => new Date());
  const [pulsing, setPulsing] = useState(false);
  const seen = useRef<Set<string> | null>(null);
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
    if (seen.current === null) {
      seen.current = new Set(notifications.data.map((item) => item.id));
      return;
    }
    const fresh = notifications.data.filter(
      (item) => !seen.current?.has(item.id) && !item.isRead,
    );
    for (const item of notifications.data) seen.current.add(item.id);
    if (!fresh.length) return;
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
        onMarkAllRead={() => void markAllRead()}
        unreadCount={unread}
        loading={notifications.isLoading && !notifications.data}
        error={notifications.isError}
        now={now}
        onOpen={onNavigate}
        onMarkRead={(ids) => void markRead(ids)}
        onSeen={markSeen}
      />
    </>
  );
}

export function NotificationCenter({
  onNavigate,
}: {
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
        opened={opened}
        onOpenedChange={setOpened}
        onNavigate={navigate}
      />
    </ToastProvider>
  );
}
