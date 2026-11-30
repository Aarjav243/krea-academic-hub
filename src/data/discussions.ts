import { notFound, redirect } from "next/navigation";
import { demoNow } from "@/lib/assignment";
import { authorize, sectionTarget } from "@/lib/authorize";
import { db } from "@/lib/db";
import { getToday } from "@/lib/demo-clock";
import { unreadEntryIds } from "@/lib/discussions-data";
import { canSeeOthers, discussionState, dropEmptyDeleted, whoSees } from "@/lib/discussions";
import { contentLocked } from "@/lib/modules-data";
import { can } from "@/lib/permissions";
import { latestAssessment, toCriteria } from "@/lib/rubrics-data";

const names = async (ids: number[]) => new Map((await db.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
const plain = (html: string) => html.replace(/<[^>]*>|&nbsp;/g, " ").replace(/\s+/g, " ").trim();

// The discussions list. A student sees only open and closed ones; staff also see scheduled and unpublished ones, marked as such.
export async function loadDiscussions(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const isStaff = can(actor, "content.edit", target);
  const now = demoNow(await getToday());
  const rows = await db.discussion.findMany({ where: { sectionId }, include: { entries: { where: { deleted: false }, select: { createdAt: true } } } });
  const assignments = await db.assignment.findMany({ where: { id: { in: rows.flatMap((d) => (d.assignmentId ? [d.assignmentId] : [])) } }, select: { id: true, points: true, dueAt: true } });
  const author = await names(rows.map((d) => d.authorId));
  const unreadRows = await db.discussionEntry.findMany({ where: { discussion: { sectionId }, deleted: false, authorId: { not: actor.id }, readBy: { none: { userId: actor.id } } }, select: { discussionId: true } });
  const items = rows
    .map((d) => {
      const a = assignments.find((x) => x.id === d.assignmentId);
      return {
        id: d.id, title: d.title, preview: plain(d.bodyHtml), author: author.get(d.authorId) ?? "Teacher", state: discussionState(d, now), pinned: d.pinned,
        graded: d.graded, points: a?.points ?? null, dueAt: a?.dueAt ?? null, posts: d.entries.length, unread: unreadRows.filter((u) => u.discussionId === d.id).length, lastAt: d.entries.reduce<Date | null>((m, e) => (!m || e.createdAt > m ? e.createdAt : m), null) ?? d.createdAt,
      };
    })
    .filter((d) => isStaff || d.state === "open" || d.state === "closed")
    .sort((x, y) => y.lastAt.getTime() - x.lastAt.getTime());
  return { sectionId, isStaff, items };
}

// One discussion with its posts. Hiding happens here, on the server: with "post first" on, a student gets only their own posts until they post;
// with anonymity on, the names of hidden authors never leave the server.
export async function loadDiscussion(sectionId: number, id: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const isStaff = can(actor, "content.edit", target);
  const now = demoNow(await getToday());
  const d = await db.discussion.findFirst({ where: { id, sectionId } });
  const state = d && discussionState(d, now);
  if (!d || !state || (!isStaff && (state === "unpublished" || state === "scheduled"))) notFound();
  if (!isStaff && (await contentLocked(sectionId, actor.id, now, "discussion", d.id))) redirect(`/courses/${sectionId}/modules`); // in a module that is not open yet
  const member = isStaff || (await db.enrollment.count({ where: { userId: actor.id, sectionId, status: "ACTIVE" } })) > 0;

  const rows = await db.discussionEntry.findMany({ where: { discussionId: d.id }, include: { likedBy: { select: { userId: true } } } });
  const hasPosted = rows.some((r) => r.authorId === actor.id && !r.deleted);
  const withheld = !canSeeOthers({ mustReplyFirst: d.mustReplyFirst, isStaff, hasPosted });
  const shown = dropEmptyDeleted(withheld ? rows.filter((r) => r.authorId === actor.id) : rows);
  const authorIds = [...new Set([d.authorId, ...shown.map((r) => r.authorId)])];
  const [who, staffRows] = await Promise.all([names(authorIds), db.enrollment.findMany({ where: { sectionId, userId: { in: authorIds }, role: { not: "STUDENT" } }, select: { userId: true } })]);
  const staffIds = new Set(staffRows.map((s) => s.userId));
  const mode = d.anonymous as "off" | "partial" | "full";

  const files = new Map((await db.file.findMany({ where: { id: { in: shown.flatMap((r) => (r.fileId && !r.deleted ? [r.fileId] : [])) } }, select: { id: true, name: true } })).map((f) => [f.id, f.name]));
  const unread = new Set(await unreadEntryIds({ discussionId: d.id, userId: actor.id }));
  const entries = shown.map((r) => {
    const v = whoSees({ mode, entryAnonymous: r.anonymous, authorIsStaff: staffIds.has(r.authorId), viewerIsStaff: isStaff, viewerIsAuthor: r.authorId === actor.id });
    return {
      id: r.id, parentId: r.parentId, createdAt: r.createdAt, editedAt: r.editedAt, deleted: r.deleted, bodyHtml: r.deleted ? "" : r.bodyHtml, text: r.deleted ? "" : plain(r.bodyHtml),
      author: v.showName ? who.get(r.authorId) ?? "Someone" : null, anonymous: v.anonymous, mine: r.authorId === actor.id, file: r.fileId && files.has(r.fileId) ? { id: r.fileId, name: files.get(r.fileId)! } : null, unread: unread.has(r.id), likes: r.likedBy.length, liked: r.likedBy.some((l) => l.userId === actor.id),
    };
  });

  // A graded discussion: its points, due date, rubric, and (for a student) their own score and rubric result.
  const a = d.assignmentId ? await db.assignment.findUnique({ where: { id: d.assignmentId }, include: { rubric: { include: { criteria: { orderBy: { position: "asc" } } } } } }) : null;
  const sub = a && !isStaff ? await db.submission.findUnique({ where: { assignmentId_userId: { assignmentId: a.id, userId: actor.id } }, include: { gradeEntries: { orderBy: { id: "desc" }, take: 1 } } }) : null;
  const assessed = sub && a?.rubric && (sub.status === "graded" || !a.rubricForGrading) ? await latestAssessment(sub.id) : null;
  const graded = a && {
    assignmentId: a.id, points: a.points, dueAt: a.dueAt, score: sub?.status === "graded" ? sub.gradeEntries[0]?.score ?? null : null,
    rubric: a.rubric && { title: a.rubric.title, criteria: toCriteria(a.rubric.criteria), scores: assessed?.scores, comments: assessed?.comments },
  };

  const preview = actor.preview != null;
  return {
    sectionId, id: d.id, title: d.title, bodyHtml: d.bodyHtml, author: who.get(d.authorId) ?? "Teacher", createdAt: d.createdAt, state, isStaff, preview,
    pinned: d.pinned, closed: d.closed, published: d.published, mode, mustReplyFirst: d.mustReplyFirst, allowLiking: d.allowLiking, lockAt: d.lockAt, delayedPostAt: d.delayedPostAt,
    canPost: !preview && member && state === "open", withheld, graded, entries,
  };
}

// The new / edit form for staff. Points, due date and the rubric live on the assignment a graded discussion owns.
export async function loadDiscussionForm(sectionId: number, id: number | null) {
  const target = await sectionTarget(sectionId);
  await authorize("content.edit", target);
  const d = id ? await db.discussion.findFirst({ where: { id, sectionId } }) : null;
  if (id && !d) notFound();
  const a = d?.assignmentId ? await db.assignment.findUnique({ where: { id: d.assignmentId } }) : null;
  const [rubrics, grades] = await Promise.all([
    db.rubric.findMany({ where: { sectionId }, orderBy: { title: "asc" }, select: { id: true, title: true } }),
    a ? db.gradeEntry.count({ where: { submission: { assignmentId: a.id } } }) : 0,
  ]);
  const iso = (x: Date | null | undefined) => x?.toISOString() ?? "";
  return {
    sectionId, id, rubrics, hasGrades: grades > 0,
    value: d
      ? { title: d.title, bodyHtml: d.bodyHtml, anonymous: d.anonymous as "off" | "partial" | "full", mustReplyFirst: d.mustReplyFirst, allowLiking: d.allowLiking, published: d.published, peerReview: d.peerReview, graded: d.graded, points: a?.points ?? 10, dueAt: iso(a?.dueAt), delayedPostAt: iso(d.delayedPostAt), lockAt: iso(d.lockAt), rubricId: a?.rubricId ?? null, rubricForGrading: a?.rubricForGrading ?? false }
      : { title: "", bodyHtml: "", anonymous: "off" as "off" | "partial" | "full", mustReplyFirst: false, allowLiking: false, published: false, peerReview: false, graded: false, points: 10, dueAt: "", delayedPostAt: "", lockAt: "", rubricId: null as number | null, rubricForGrading: false },
  };
}
