import { useQuery, useQueryClient } from '@tanstack/react-query';
import { markNotificationSeen } from '../../../api/src/notifications/seen.ts';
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

type BoardCache = {
  columns?: {
    tasks: {
      id: string;
      acknowledgements?: {
        count: number;
        acknowledgedByMe: boolean;
        preview: unknown[];
      };
    }[];
  }[];
};

export function useNotificationSeen() {
  const queryClient = useQueryClient();
  return {
    markSeen: async (notificationId: string) => {
      const current =
        queryClient.getQueryData<Notification[]>(notificationKeys.all) ?? [];
      const target = current.find((item) => item.id === notificationId);
      const taskId = target?.target.kind === 'card' ? target.target.id : null;
      const previousNotes = current;
      const previousBoards = queryClient.getQueriesData<BoardCache>({
        queryKey: ['board'],
      });
      queryClient.setQueryData<Notification[]>(
        notificationKeys.all,
        current.map((item) =>
          item.id === notificationId ? markNotificationSeen(item) : item,
        ),
      );
      if (taskId) {
        queryClient.setQueriesData<BoardCache>(
          { queryKey: ['board'] },
          (board) => {
            if (!board?.columns) return board;
            return {
              ...board,
              columns: board.columns.map((column) => ({
                ...column,
                tasks: column.tasks.map((task) => {
                  if (task.id !== taskId) return task;
                  const summary = task.acknowledgements ?? {
                    count: 0,
                    acknowledgedByMe: false,
                    preview: [],
                  };
                  if (summary.acknowledgedByMe) return task;
                  return {
                    ...task,
                    acknowledgements: {
                      ...summary,
                      acknowledgedByMe: true,
                      count: summary.count + 1,
                    },
                  };
                }),
              })),
            };
          },
        );
      }
      try {
        await notificationRequest(`/notifications/${notificationId}/seen`, {
          method: 'POST',
        });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
          queryClient.invalidateQueries({ queryKey: ['board'] }),
          queryClient.invalidateQueries({
            queryKey: ['task-acknowledgements'],
          }),
        ]);
      } catch (error) {
        queryClient.setQueryData(notificationKeys.all, previousNotes);
        for (const [key, data] of previousBoards)
          queryClient.setQueryData(key, data);
        throw error;
      }
    },
  };
}
