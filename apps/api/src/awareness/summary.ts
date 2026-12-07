export const OVERDUE_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export type AwarenessFilter = 'unseen' | 'overdue' | 'all';

export type AwarenessPerson = {
  userId: string;
  name: string;
  seenAt: string | null;
  ageDays: number;
};

export type AwarenessTask = {
  id: string;
  title: string;
  people: AwarenessPerson[];
};

export type AwarenessSource = {
  id: string;
  title: string;
  createdAt: string;
  people: {
    userId: string;
    name: string;
    seenAt: string | null;
    accessSince: string | null;
  }[];
};

export function appearedAt(taskCreatedAt: string, accessSince: string | null) {
  const created = new Date(taskCreatedAt);
  const createdMs = created.getTime();
  if (!Number.isFinite(createdMs)) return new Date(0);
  if (!accessSince) return created;
  const accessMs = new Date(accessSince).getTime();
  if (!Number.isFinite(accessMs)) return created;
  return new Date(Math.max(createdMs, accessMs));
}

export function ageInDays(from: Date, now: Date) {
  const elapsed = now.getTime() - from.getTime();
  if (!Number.isFinite(elapsed) || elapsed <= 0) return 0;
  return Math.floor(elapsed / DAY_MS);
}

export function ageLabel(days: number) {
  if (days < 1) return 'меньше дня';
  if (days < OVERDUE_DAYS) return days === 1 ? '1 день' : `${days} дня`;
  if (days === OVERDUE_DAYS) return '3 дня';
  return 'дольше';
}

function unseenAge(task: AwarenessTask) {
  const ages = task.people
    .filter((person) => person.seenAt == null)
    .map((person) => person.ageDays);
  return ages.length ? Math.max(...ages) : 0;
}

export function buildAwareness(
  tasks: AwarenessSource[],
  now: Date,
): AwarenessTask[] {
  return tasks
    .map((task) => ({
      id: task.id,
      title: task.title,
      people: task.people
        .map((person) => ({
          userId: person.userId,
          name: person.name,
          seenAt: person.seenAt,
          ageDays: ageInDays(
            appearedAt(task.createdAt, person.accessSince),
            now,
          ),
        }))
        .sort((left, right) => {
          const unseen =
            Number(left.seenAt != null) - Number(right.seenAt != null);
          if (unseen !== 0) return unseen;
          return right.ageDays - left.ageDays;
        }),
    }))
    .sort((left, right) => unseenAge(right) - unseenAge(left));
}

export function isOverduePerson(person: AwarenessPerson) {
  return person.seenAt == null && person.ageDays >= OVERDUE_DAYS;
}

export function filterAwareness(
  tasks: readonly AwarenessTask[],
  filter: AwarenessFilter,
) {
  if (filter === 'all') return [...tasks];
  if (filter === 'overdue')
    return tasks.filter((task) => task.people.some(isOverduePerson));
  return tasks.filter((task) =>
    task.people.some((person) => person.seenAt == null),
  );
}

/** Tasks that are still unseen, including those already past 3 days. */
export function unseenOrOverdueCount(tasks: readonly AwarenessTask[]) {
  const ids = new Set<string>();
  for (const task of filterAwareness(tasks, 'unseen')) ids.add(task.id);
  for (const task of filterAwareness(tasks, 'overdue')) ids.add(task.id);
  return ids.size;
}

export function canReadAwareness(userId: string, ownerId: string) {
  return userId === ownerId;
}

export function awarenessEmptyCopy(filter: AwarenessFilter) {
  if (filter === 'unseen') return 'Все задачи в беклоге уже посмотрели';
  if (filter === 'overdue')
    return 'Нет задач, которые не смотрели дольше 3 дней';
  return 'В беклоге пока нет задач';
}
