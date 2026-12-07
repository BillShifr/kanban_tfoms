import { Button, Drawer, Stack, Tabs, Text } from '@mantine/core';
import { Eye, ScanEye } from 'lucide-react';
import {
  OVERDUE_DAYS,
  ageLabel,
  awarenessEmptyCopy,
  filterAwareness,
  isOverduePerson,
  type AwarenessFilter,
  type AwarenessTask,
} from '../../../api/src/awareness/summary.ts';

function seenTime(value: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export function AwarenessDrawer({
  opened,
  onClose,
  tasks,
  filter,
  onFilterChange,
  loading,
  error,
  onOpenTask,
}: {
  opened: boolean;
  onClose: () => void;
  tasks: AwarenessTask[];
  filter: AwarenessFilter;
  onFilterChange: (filter: AwarenessFilter) => void;
  loading: boolean;
  error: boolean;
  onOpenTask: (taskId: string) => void;
}) {
  const visible = filterAwareness(tasks, filter);
  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="right"
      size={420}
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
      closeButtonProps={{ 'aria-label': 'Закрыть сводку ознакомления' }}
      classNames={{
        content: 'notification-drawer awareness-drawer',
        header: 'notification-drawer-header',
        body: 'notification-drawer-body',
        title: 'notification-drawer-title',
      }}
      data-testid="awareness-drawer"
      title={<strong>Кто смотрел беклог</strong>}
    >
      <Tabs
        value={filter}
        onChange={(value) => {
          if (value === 'unseen' || value === 'overdue' || value === 'all')
            onFilterChange(value);
        }}
      >
        <Tabs.List grow>
          <Tabs.Tab value="unseen" data-testid="awareness-tab-unseen">
            Не смотрели
          </Tabs.Tab>
          <Tabs.Tab value="overdue" data-testid="awareness-tab-overdue">
            Просрочено {OVERDUE_DAYS} дня
          </Tabs.Tab>
          <Tabs.Tab value="all" data-testid="awareness-tab-all">
            Все
          </Tabs.Tab>
        </Tabs.List>
      </Tabs>
      {loading ? (
        <Text c="dimmed" size="sm">
          Загрузка…
        </Text>
      ) : error ? (
        <Text c="red" role="alert">
          Не удалось загрузить сводку
        </Text>
      ) : visible.length === 0 ? (
        <div
          className="empty-state notification-empty"
          data-testid="awareness-empty"
        >
          <ScanEye size={28} />
          <span>{awarenessEmptyCopy(filter)}</span>
        </div>
      ) : (
        <Stack gap="sm" className="awareness-tasks">
          {visible.map((task) => (
            <article
              key={task.id}
              className="awareness-task"
              data-testid="awareness-task"
            >
              <Button
                variant="subtle"
                color="gray"
                className="awareness-task-open"
                onClick={() => onOpenTask(task.id)}
              >
                {task.title}
              </Button>
              <ul className="awareness-people">
                {task.people.map((person) => {
                  const overdue = isOverduePerson(person);
                  return (
                    <li
                      key={person.userId}
                      className={overdue ? 'is-overdue' : undefined}
                      data-overdue={overdue ? 'true' : 'false'}
                    >
                      <Eye
                        size={16}
                        className={person.seenAt ? 'is-seen' : undefined}
                        aria-hidden="true"
                      />
                      <span>
                        <strong>{person.name}</strong>
                        {person.seenAt ? (
                          <time dateTime={person.seenAt}>
                            {seenTime(person.seenAt)}
                          </time>
                        ) : (
                          <em>не смотрел</em>
                        )}
                      </span>
                      <span className="awareness-age">
                        {ageLabel(person.ageDays)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </article>
          ))}
        </Stack>
      )}
    </Drawer>
  );
}
