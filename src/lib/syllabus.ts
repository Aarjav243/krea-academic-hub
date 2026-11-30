// Pure rules for the Syllabus page's Course Summary table (tasks.md 3.12).
type Item = { id: number; title: string; dueAt: Date | null; points: number; groupId: number | null };
export type SummaryRow = { id: number; title: string; dueAt: Date | null; points: number; group: string | null };

// Due date first, undated work last, then by title.
export function summaryRows(items: Item[], groups: { id: number; name: string }[]): SummaryRow[] {
  const name = new Map(groups.map((g) => [g.id, g.name]));
  return items
    .map((i) => ({ id: i.id, title: i.title, dueAt: i.dueAt, points: i.points, group: (i.groupId != null && name.get(i.groupId)) || null }))
    .sort((a, b) => (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity) || a.title.localeCompare(b.title));
}

// The row Jump to Today scrolls to: the first dated row due today (from midnight UTC) or later. If all dated work is past, the last dated row. -1 when nothing has a date.
export function todayIndex(rows: SummaryRow[], now: Date): number {
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const next = rows.findIndex((r) => r.dueAt != null && r.dueAt.getTime() >= start);
  return next >= 0 ? next : rows.findLastIndex((r) => r.dueAt != null);
}
