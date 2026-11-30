// Pure rules for discussions (tasks.md 3.4). Nothing here touches the database.
export function validateDiscussion(d: { title: string; graded: boolean; points: number; dueAt: Date | null; delayedPostAt: Date | null; lockAt: Date | null }): string | null {
  if (!d.title.trim()) return "Give the discussion a title.";
  if (d.graded && !(d.points >= 0)) return "Points must be 0 or more.";
  if (d.delayedPostAt && d.lockAt && d.lockAt <= d.delayedPostAt) return "The lock date must be after the date the discussion opens.";
  if (d.graded && d.dueAt && d.delayedPostAt && d.dueAt < d.delayedPostAt) return "The due date cannot be before the discussion opens.";
  return null;
}

// Students see only open and closed ones; staff see all four. Nobody can post once it is closed (flag or lock date).
export function discussionState(d: { published: boolean; delayedPostAt: Date | null; lockAt: Date | null; closed: boolean }, now: Date): "unpublished" | "scheduled" | "closed" | "open" {
  if (!d.published) return "unpublished";
  if (d.delayedPostAt && d.delayedPostAt > now) return "scheduled";
  if (d.closed || (d.lockAt && d.lockAt <= now)) return "closed";
  return "open";
}

// Anonymous discussions: partial = a student may post anonymously; full = every student is anonymous to the others.
// Teachers always post under their own name. Staff and the author still see who wrote it (`anonymous` tells the screen to say so).
export function whoSees(x: { mode: "off" | "partial" | "full"; entryAnonymous: boolean; authorIsStaff: boolean; viewerIsStaff: boolean; viewerIsAuthor: boolean }) {
  const hiddenFromOthers = !x.authorIsStaff && (x.mode === "full" || (x.mode === "partial" && x.entryAnonymous));
  return { showName: !hiddenFromOthers || x.viewerIsStaff || x.viewerIsAuthor, anonymous: hiddenFromOthers };
}

// "Users must post before seeing replies": a student sees other people's posts only after their own post.
export const canSeeOthers = (x: { mustReplyFirst: boolean; isStaff: boolean; hasPosted: boolean }) => !x.mustReplyFirst || x.isStaff || x.hasPosted;

type Row = { id: number; parentId: number | null; createdAt: Date };
export type Thread<T extends Row> = T & { replies: Thread<T>[] };

// A deleted post stays (as a placeholder) only while a live post sits somewhere under it.
export function dropEmptyDeleted<T extends Row & { deleted: boolean }>(rows: T[]): T[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const kept = new Set<number>();
  for (const r of rows) {
    for (let at: T | undefined = r.deleted ? undefined : r; at && !kept.has(at.id); at = at.parentId == null ? undefined : byId.get(at.parentId)) kept.add(at.id);
  }
  return rows.filter((r) => kept.has(r.id));
}

// Top posts oldest first; replies nest under their parent, oldest first. A reply whose parent is missing becomes a top post.
export function buildThreads<T extends Row>(rows: T[]): Thread<T>[] {
  const nodes = new Map(rows.map((r) => [r.id, { ...r, replies: [] as Thread<T>[] }]));
  const top: Thread<T>[] = [];
  for (const r of [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id)) {
    const node = nodes.get(r.id)!;
    const parent = r.parentId == null ? undefined : nodes.get(r.parentId);
    (parent ? parent.replies : top).push(node);
  }
  return top;
}

export const countThreads = <T extends Row>(t: Thread<T>[]): number => t.reduce((n, x) => n + 1 + countThreads(x.replies), 0);

// Keeps a post that matches, or has a matching reply somewhere below it, with the path down to it.
export function filterThreads<T extends Row>(t: Thread<T>[], keep: (x: T) => boolean): Thread<T>[] {
  return t.flatMap((x) => {
    const replies = filterThreads(x.replies, keep);
    return replies.length || keep(x) ? [{ ...x, replies }] : [];
  });
}

export const sortThreads = <T extends Row>(t: Thread<T>[], order: "newest" | "oldest") => (order === "oldest" ? t : [...t].reverse());
