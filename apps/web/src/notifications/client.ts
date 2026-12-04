import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import {
  ensureLiveDelivery,
  readNotificationFeed,
  setNotificationWorkspaceTarget,
} from './feed';
import type { NotificationWorkspaceTarget } from './types';

/**
 * There is no notifications API or websocket in this app. The hook polls a
 * fixture store through the same react-query key a server feed would use.
 * The server feed is not part of this change.
 */
export const notificationKeys = {
  all: ['notifications'] as const,
};

export async function fetchNotifications() {
  return readNotificationFeed();
}

export function useNotifications(
  workspace: NotificationWorkspaceTarget | null,
) {
  const queryClient = useQueryClient();
  setNotificationWorkspaceTarget(workspace);
  useEffect(() => {
    if (!workspace?.boardId) return;
    void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
  }, [
    workspace?.boardId,
    workspace?.boardName,
    workspace?.cardId,
    workspace?.cardTitle,
    queryClient,
  ]);
  useEffect(() => {
    if (!workspace?.boardId) return;
    ensureLiveDelivery(() => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    });
  }, [workspace?.boardId, queryClient]);
  return useQuery({
    queryKey: notificationKeys.all,
    queryFn: fetchNotifications,
    refetchInterval: 15_000,
  });
}
