import { expect, test } from "vitest";
import { buildThreads, canSeeOthers, countThreads, discussionState, dropEmptyDeleted, filterThreads, sortThreads, validateDiscussion, whoSees } from "./discussions";

const D = (day: number, h = 0) => new Date(Date.UTC(2026, 7, day, h));
const e = (id: number, parentId: number | null, day = id, o: { deleted?: boolean; text?: string } = {}) => ({ id, parentId, createdAt: D(day), deleted: o.deleted ?? false, text: o.text ?? `post ${id}` });

test("a discussion needs a title; a graded one needs points; the dates must be in order", () => {
  const ok = { title: "Intro", graded: false, points: 0, dueAt: null, delayedPostAt: null, lockAt: null };
  expect(validateDiscussion(ok)).toBeNull();
  expect(validateDiscussion({ ...ok, title: " " })).toMatch(/title/);
  expect(validateDiscussion({ ...ok, graded: true, points: -1 })).toMatch(/points/i);
  expect(validateDiscussion({ ...ok, delayedPostAt: D(10), lockAt: D(5) })).toMatch(/lock/i);
  expect(validateDiscussion({ ...ok, graded: true, points: 5, dueAt: D(3), delayedPostAt: D(10) })).toMatch(/due/i);
});

test("state: unpublished, scheduled, closed (flag or lock date) and open", () => {
  const now = D(10);
  const s = (o = {}) => discussionState({ published: true, delayedPostAt: null, lockAt: null, closed: false, ...o }, now);
  expect(s()).toBe("open");
  expect(s({ published: false })).toBe("unpublished");
  expect(s({ delayedPostAt: D(11) })).toBe("scheduled");
  expect(s({ delayedPostAt: D(9) })).toBe("open");
  expect(s({ closed: true })).toBe("closed");
  expect(s({ lockAt: D(10) })).toBe("closed");
  expect(s({ lockAt: D(11) })).toBe("open");
});

test("names: off shows everyone; partial hides students who chose it; full hides every student. Teachers and the author still see it", () => {
  const w = (mode: "off" | "partial" | "full", o: Partial<Parameters<typeof whoSees>[0]> = {}) =>
    whoSees({ mode, entryAnonymous: false, authorIsStaff: false, viewerIsStaff: false, viewerIsAuthor: false, ...o });
  expect(w("off")).toEqual({ showName: true, anonymous: false });
  expect(w("off", { entryAnonymous: true })).toEqual({ showName: true, anonymous: false }); // the flag means nothing when anonymity is off
  expect(w("partial")).toEqual({ showName: true, anonymous: false });
  expect(w("partial", { entryAnonymous: true })).toEqual({ showName: false, anonymous: true });
  expect(w("partial", { entryAnonymous: true, viewerIsStaff: true })).toEqual({ showName: true, anonymous: true });
  expect(w("partial", { entryAnonymous: true, viewerIsAuthor: true })).toEqual({ showName: true, anonymous: true });
  expect(w("full")).toEqual({ showName: false, anonymous: true });
  expect(w("full", { authorIsStaff: true })).toEqual({ showName: true, anonymous: false }); // teachers post under their own name
  expect(w("full", { viewerIsStaff: true })).toEqual({ showName: true, anonymous: true });
});

test("must reply first: a student sees other people's posts only after posting; staff always see them", () => {
  expect(canSeeOthers({ mustReplyFirst: false, isStaff: false, hasPosted: false })).toBe(true);
  expect(canSeeOthers({ mustReplyFirst: true, isStaff: false, hasPosted: false })).toBe(false);
  expect(canSeeOthers({ mustReplyFirst: true, isStaff: false, hasPosted: true })).toBe(true);
  expect(canSeeOthers({ mustReplyFirst: true, isStaff: true, hasPosted: false })).toBe(true);
});

test("threads nest replies under their parent, oldest reply first; a reply whose parent is gone becomes a top post", () => {
  const t = buildThreads([e(3, 1), e(1, null), e(2, null), e(4, 3), e(5, 99)]);
  expect(t.map((n) => n.id)).toEqual([1, 2, 5]);
  expect(t[0].replies.map((n) => n.id)).toEqual([3]);
  expect(t[0].replies[0].replies.map((n) => n.id)).toEqual([4]);
  expect(countThreads(t)).toBe(5);
});

test("a deleted post stays only when someone replied under it", () => {
  const kept = dropEmptyDeleted([e(1, null, 1, { deleted: true }), e(2, 1), e(3, null, 3, { deleted: true }), e(4, 3, 4, { deleted: true })]);
  expect(kept.map((x) => x.id)).toEqual([1, 2]);
});

test("search keeps a post that matches or has a matching reply, with the path down to it", () => {
  const t = buildThreads([e(1, null, 1, { text: "weather" }), e(2, 1, 2, { text: "a cat" }), e(3, null, 3, { text: "dogs" })]);
  const f = filterThreads(t, (n) => n.text.includes("cat"));
  expect(f.map((n) => n.id)).toEqual([1]);
  expect(f[0].replies.map((n) => n.id)).toEqual([2]);
  expect(filterThreads(t, () => true)).toHaveLength(2);
  expect(filterThreads(t, () => false)).toEqual([]);
});

test("sort changes the order of top posts only; replies stay oldest first", () => {
  const t = buildThreads([e(1, null), e(2, null), e(3, 1), e(4, 1)]);
  const s = sortThreads(t, "newest");
  expect(s.map((n) => n.id)).toEqual([2, 1]);
  expect(s[1].replies.map((n) => n.id)).toEqual([3, 4]);
  expect(sortThreads(t, "oldest").map((n) => n.id)).toEqual([1, 2]);
});
