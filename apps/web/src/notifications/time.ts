import type { NotificationGroup } from './types';

export type DateBucket = 'today' | 'yesterday' | 'earlier';

const bucketLabel: Record<DateBucket, string> = {
  today: 'Сегодня',
  yesterday: 'Вчера',
  earlier: 'Ранее',
};

function startOfLocalDay(value: Date) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

export function dateBucket(iso: string, now = new Date()): DateBucket {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'earlier';
  const today = startOfLocalDay(now).getTime();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const stamp = date.getTime();
  if (stamp >= today) return 'today';
  if (stamp >= yesterday.getTime()) return 'yesterday';
  return 'earlier';
}

export function groupByDate(groups: NotificationGroup[], now = new Date()) {
  const order: DateBucket[] = ['today', 'yesterday', 'earlier'];
  const buckets = new Map<DateBucket, NotificationGroup[]>();
  for (const group of groups) {
    const bucket = dateBucket(group.createdAt, now);
    const list = buckets.get(bucket) ?? [];
    list.push(group);
    buckets.set(bucket, list);
  }
  return order
    .filter((bucket) => (buckets.get(bucket)?.length ?? 0) > 0)
    .map((bucket) => ({
      bucket,
      label: bucketLabel[bucket],
      groups: buckets.get(bucket) ?? [],
    }));
}

export function formatNotificationTime(iso: string, now = new Date()) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diff = now.getTime() - date.getTime();
  const minute = 60_000;
  const hour = 60 * minute;
  if (diff < minute) return 'только что';
  if (diff < hour) return `${Math.floor(diff / minute)} мин назад`;
  const bucket = dateBucket(iso, now);
  if (bucket === 'today') return `${Math.floor(diff / hour)} ч назад`;
  const clock = new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
  if (bucket === 'yesterday') return `вчера, ${clock}`;
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
