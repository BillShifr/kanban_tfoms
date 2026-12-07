export type ColumnArchiveCode =
  'BACKLOG_COLUMN' | 'COMPLETION_COLUMN' | 'COLUMN_HAS_TASKS' | 'LAST_COLUMN';

export function columnArchiveRefusal(column: {
  isBacklog: boolean;
  isCompletion: boolean;
  hasTasks: boolean;
  activeColumnCount: number;
}): ColumnArchiveCode | null {
  if (column.isBacklog) return 'BACKLOG_COLUMN';
  if (column.isCompletion) return 'COMPLETION_COLUMN';
  if (column.hasTasks) return 'COLUMN_HAS_TASKS';
  if (column.activeColumnCount <= 1) return 'LAST_COLUMN';
  return null;
}

/** Renaming changes the label only. The backlog flag stays. */
export function columnAfterRename<
  T extends { name: string; isBacklog: boolean },
>(column: T, name: string): T {
  return { ...column, name, isBacklog: column.isBacklog };
}

export function completionTargetRefusal(column: {
  isBacklog: boolean;
}): 'BACKLOG_COLUMN' | null {
  if (column.isBacklog) return 'BACKLOG_COLUMN';
  return null;
}
