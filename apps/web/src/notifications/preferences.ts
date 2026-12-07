import { useEffect, useState } from 'react';
import { notificationTypes } from './types';
import type {
  Notification,
  NotificationChannel,
  NotificationPreferences,
  NotificationType,
} from './types';

const STORAGE_KEY = 'kanban.notification-preferences.v1';

export function defaultNotificationPreferences(): NotificationPreferences {
  return {
    'board.member_added': 'in-app',
    'comment.mentioned': 'in-app',
    'card.bulk_moved': 'in-app',
    'card.created': 'in-app',
    'card.assigned': 'in-app',
  };
}

function isChannel(value: unknown): value is NotificationChannel {
  return (
    value === 'in-app' ||
    value === 'push' ||
    value === 'email' ||
    value === 'off'
  );
}

export function readNotificationPreferences(): NotificationPreferences {
  const defaults = defaultNotificationPreferences();
  if (typeof localStorage === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<
      Record<NotificationType, unknown>
    >;
    const next = { ...defaults };
    for (const type of notificationTypes) {
      const channel = parsed[type];
      if (isChannel(channel)) next[type] = channel;
    }
    return next;
  } catch {
    return defaults;
  }
}

export function selectInAppNotifications(
  items: Notification[],
  preferences: NotificationPreferences,
) {
  return items.filter((item) => preferences[item.type] === 'in-app');
}

export function useNotificationPreferences() {
  const [preferences, setPreferences] = useState<NotificationPreferences>(
    readNotificationPreferences,
  );
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY)
        setPreferences(readNotificationPreferences());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const setChannel = (type: NotificationType, channel: NotificationChannel) => {
    setPreferences((current) => {
      const next = { ...current, [type]: channel };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* Preferences stay in memory when storage is unavailable. */
      }
      return next;
    });
  };
  return { preferences, setChannel };
}
