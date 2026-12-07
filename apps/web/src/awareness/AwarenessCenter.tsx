import { ActionIcon, Indicator } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { ScanEye } from 'lucide-react';
import { useState } from 'react';
import {
  unseenOrOverdueCount,
  type AwarenessFilter,
  type AwarenessTask,
} from '../../../api/src/awareness/summary.ts';
import { AwarenessDrawer } from './AwarenessDrawer';

async function loadAwareness(boardId: string) {
  const response = await fetch(`/api/boards/${boardId}/awareness`, {
    credentials: 'include',
  });
  if (!response.ok) throw new Error('Не удалось загрузить сводку');
  return (await response.json()) as {
    tasks: AwarenessTask[];
    unseenOrOverdueCount: number;
  };
}

function badgeLabel(count: number) {
  if (count <= 0) return 'Сводка ознакомления';
  return `Сводка ознакомления, ${count} без просмотра или просрочено`;
}

export function AwarenessCenter({
  boardId,
  enabled,
  onOpenTask,
}: {
  boardId: string | null;
  enabled: boolean;
  onOpenTask: (taskId: string) => void;
}) {
  const [opened, setOpened] = useState(false);
  const [filter, setFilter] = useState<AwarenessFilter>('unseen');
  const awareness = useQuery({
    queryKey: ['board-awareness', boardId],
    queryFn: () => loadAwareness(boardId!),
    enabled: Boolean(boardId && enabled),
    refetchInterval: 15_000,
  });
  if (!enabled || !boardId) return null;
  const tasks = awareness.data?.tasks ?? [];
  const count = unseenOrOverdueCount(tasks);
  return (
    <>
      <Indicator
        className="notification-bell awareness-bell"
        label={count > 99 ? '99+' : count}
        size={16}
        color="teal"
        disabled={count === 0}
        offset={4}
        inline
        data-testid="awareness-badge"
      >
        <ActionIcon
          variant="subtle"
          color="gray"
          size="lg"
          aria-label={badgeLabel(count)}
          aria-expanded={opened}
          aria-haspopup="dialog"
          data-testid="awareness-bell"
          onClick={() => setOpened((value) => !value)}
        >
          <ScanEye size={20} />
        </ActionIcon>
      </Indicator>
      <AwarenessDrawer
        opened={opened}
        onClose={() => setOpened(false)}
        tasks={tasks}
        filter={filter}
        onFilterChange={setFilter}
        loading={awareness.isLoading && !awareness.data}
        error={awareness.isError}
        onOpenTask={(taskId) => {
          setOpened(false);
          onOpenTask(taskId);
        }}
      />
    </>
  );
}
