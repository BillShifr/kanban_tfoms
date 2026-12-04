import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Notification } from './types';

export const notificationKeys = {
  all: ['notifications'] as const,
};

async function notificationRequest<T>(path: string, init: RequestInit = {}) {
  const hasBody = init.body !== undefined;
  const response = await fetch('/api' + path, {
    credentials: 'include',
    ...init,
    headers: {
      ...(hasBody ? { 'content-type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) throw new Error('Не удалось обновить уведомления');
  const body = await response.text();
  if (!body) return undefined as T;
  return JSON.parse(body) as T;
}

export function useNotifications() {
  return useQuery({
    queryKey: notificationKeys.all,
    queryFn: async () => {
      const body = await notificationRequest<{ notifications: Notification[] }>(
        '/notifications',
      );
      return body.notifications;
    },
    refetchInterval: 5_000,
  });
}

export function useNotificationRead() {
  const queryClient = useQueryClient();
  const apply = (ids: ReadonlySet<string> | 'all') => {
    queryClient.setQueryData<Notification[]>(notificationKeys.all, (current) =>
      (current ?? []).map((item) =>
        ids === 'all' || ids.has(item.id) ? { ...item, isRead: true } : item,
      ),
    );
  };
  return {
    markRead: async (ids: string[]) => {
      apply(new Set(ids));
      await Promise.all(
        ids.map((id) =>
          notificationRequest(`/notifications/${id}/read`, { method: 'POST' }),
        ),
      );
      await queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
    markAllRead: async () => {
      apply('all');
      await notificationRequest('/notifications/read-all', { method: 'POST' });
      await queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  };
}
