export function ruPlural(
  count: number,
  one: string,
  few: string,
  many: string,
) {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

export function givenName(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (!parts.length) return '•';
  return parts
    .map((part) => part[0]?.toLocaleUpperCase('ru-RU') ?? '')
    .join('');
}

/** «Иван», «Иван и Мария» or «Иван и ещё 3 человека». Names are newest first. */
export function formatActorsLabel(names: readonly string[]) {
  const unique: string[] = [];
  for (const name of names) {
    const trimmed = name.trim();
    if (!trimmed || unique.includes(trimmed)) continue;
    unique.push(trimmed);
  }
  if (!unique.length) return null;
  if (unique.length === 1) return unique[0];
  const first = givenName(unique[0]);
  if (unique.length === 2) return `${first} и ${givenName(unique[1])}`;
  const rest = unique.length - 1;
  return `${first} и ещё ${rest} ${ruPlural(rest, 'человек', 'человека', 'человек')}`;
}

export function mentionTitle(count: number) {
  if (count === 1) return 'Вас упомянули в комментарии';
  const word = ruPlural(count, 'комментарии', 'комментариях', 'комментариях');
  return `Вас упомянули в ${count} ${word}`;
}

export function cardsMovedTitle(count: number, boardName: string) {
  const word = ruPlural(count, 'карточка', 'карточки', 'карточек');
  return `Перемещено ${count} ${word} на доске «${boardName}»`;
}

export function memberAddedTitle(boardName: string) {
  return `Вас добавили на доску «${boardName}»`;
}

export function taskCreatedTitle(boardName: string, taskTitle: string) {
  return `На доске «${boardName}» новая задача «${taskTitle}»`;
}

export function tasksCreatedBurstTitle(boardName: string, count: number) {
  const word = ruPlural(count, 'новая задача', 'новые задачи', 'новых задач');
  return `На доске «${boardName}» ${count} ${word}`;
}

export function taskAssignedTitle(taskTitle: string) {
  return `Вам назначена задача «${taskTitle}»`;
}

export function unreadBellLabel(count: number) {
  if (count <= 0) return 'Уведомления';
  const word = ruPlural(
    count,
    'непрочитанное',
    'непрочитанных',
    'непрочитанных',
  );
  return `Уведомления, ${count} ${word}`;
}
