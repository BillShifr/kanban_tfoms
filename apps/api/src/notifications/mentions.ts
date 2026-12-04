const mentionPattern =
  /@\[([^\]\n]{1,120})\]\(([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\)/gi;

export function mentionToken(name: string, userId: string) {
  const label = name.replaceAll(/[\[\]]/g, '').trim() || 'Участник';
  return `@[${label}](${userId})`;
}

/** User ids explicitly mentioned in a comment. Duplicates collapse to one. */
export function mentionUserIds(body: string) {
  const ids: string[] = [];
  for (const match of body.matchAll(mentionPattern)) {
    const id = match[2]?.toLowerCase();
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

export function mentionExcerpt(body: string) {
  const plain = body.replace(mentionPattern, '$1').replace(/\s+/g, ' ').trim();
  return plain.length > 140 ? `${plain.slice(0, 139)}…` : plain;
}
