import { db } from "./db";
import { noticeRows } from "./notify";
import { contentLocked } from "./modules-data";
import { discussionState, validateDiscussion, canSeeOthers } from "./discussions";
import { checkLength } from "./text-limits";

export type DiscussionFields = {
  title: string; bodyHtml: string; anonymous: "off" | "partial" | "full"; mustReplyFirst: boolean; allowLiking: boolean; published: boolean; peerReview: boolean;
  graded: boolean; points: number; dueAt: Date | null; delayedPostAt: Date | null; lockAt: Date | null; // points, dueAt and the rubric live on the assignment a graded discussion owns
  rubricId?: number | null; rubricForGrading?: boolean;
};

const plain = (html: string) => html.replace(/<[^>]*>|&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const notFound = () => new Error("That discussion was not found in this course.");
const findDiscussion = async (sectionId: number, id: number) => (await db.discussion.findFirst({ where: { id, sectionId } })) ?? Promise.reject(notFound());

// Someone in this course: a student (active) or a teacher / TA.
async function member(sectionId: number, userId: number) {
  const rows = await db.enrollment.findMany({ where: { sectionId, userId, status: "ACTIVE" } });
  return rows.length ? { staff: rows.some((r) => r.role !== "STUDENT") } : null;
}

async function entryIn(sectionId: number, entryId: number) {
  const e = await db.discussionEntry.findUnique({ where: { id: entryId }, include: { discussion: true } });
  if (!e || e.discussion.sectionId !== sectionId) throw new Error("That post was not found.");
  return e;
}

export const hasGrades = async (assignmentId: number) => (await db.gradeEntry.count({ where: { submission: { assignmentId } } })) > 0;

// Everything a graded discussion's assignment owns, deleted children first. Only used when no grades exist.
export const dropAssignment = (assignmentId: number) => {
  const own = { submission: { assignmentId } };
  return [
    db.submissionAttempt.deleteMany({ where: own }), db.submissionComment.deleteMany({ where: own }), db.rubricAssessment.deleteMany({ where: own }),
    db.submission.deleteMany({ where: { assignmentId } }), db.assignmentOverride.deleteMany({ where: { assignmentId } }), db.assignment.delete({ where: { id: assignmentId } }),
  ];
};

// Create or change a discussion. A graded one owns an Assignment row (submission type "discussion"), so SpeedGrader and the gradebook just work.
export async function saveDiscussion(x: { sectionId: number; id?: number; actorId: number; fields: DiscussionFields }) {
  const f = x.fields;
  const problem = validateDiscussion(f);
  if (problem) throw new Error(problem);
  checkLength(f.title, f.bodyHtml);
  if (f.graded && f.rubricId && !(await db.rubric.findFirst({ where: { id: f.rubricId, sectionId: x.sectionId } }))) throw new Error("That rubric was not found in this course.");
  const before = x.id ? await findDiscussion(x.sectionId, x.id) : null;
  const aid = before?.assignmentId ?? null;
  if (aid && !f.graded && (await hasGrades(aid))) throw new Error("This discussion already has grades, so it cannot be changed to ungraded.");

  const data = { title: f.title.trim(), bodyHtml: f.bodyHtml, anonymous: f.anonymous, mustReplyFirst: f.mustReplyFirst, allowLiking: f.allowLiking, published: f.published, peerReview: f.peerReview, graded: f.graded, delayedPostAt: f.delayedPostAt, lockAt: f.lockAt };
  const saved = before ? await db.discussion.update({ where: { id: before.id }, data }) : await db.discussion.create({ data: { ...data, sectionId: x.sectionId, authorId: x.actorId } });

  if (!f.graded) {
    if (aid) await db.$transaction([...dropAssignment(aid), db.discussion.update({ where: { id: saved.id }, data: { assignmentId: null } })]);
    return saved;
  }
  const a = {
    title: data.title, bodyHtml: f.bodyHtml, points: f.points, submissionTypes: "discussion", published: f.published, peerReview: f.peerReview,
    dueAt: f.dueAt, availableFrom: f.delayedPostAt, availableUntil: f.lockAt,
    ...(f.rubricId === undefined ? {} : { rubricId: f.rubricId, rubricForGrading: !!f.rubricId && !!f.rubricForGrading }),
  };
  const assignment = aid ? await db.assignment.update({ where: { id: aid }, data: a }) : await db.assignment.create({ data: { ...a, sectionId: x.sectionId } });
  return aid ? saved : db.discussion.update({ where: { id: saved.id }, data: { assignmentId: assignment.id } });
}

// Pin, close for comments, or publish / unpublish. A graded discussion's assignment follows the published flag.
export async function setDiscussionFlags(x: { sectionId: number; id: number; flags: Partial<{ pinned: boolean; closed: boolean; published: boolean }> }) {
  const d = await findDiscussion(x.sectionId, x.id);
  await db.discussion.update({ where: { id: d.id }, data: x.flags });
  if (d.assignmentId && x.flags.published !== undefined) await db.assignment.update({ where: { id: d.assignmentId }, data: { published: x.flags.published } });
}

export async function deleteDiscussion(x: { sectionId: number; id: number }) {
  const d = await findDiscussion(x.sectionId, x.id);
  if (d.assignmentId && (await hasGrades(d.assignmentId))) throw new Error("This discussion already has grades, so it cannot be deleted.");
  const entries = { entry: { discussionId: d.id } };
  await db.$transaction([
    db.discussionLike.deleteMany({ where: entries }), db.discussionEntryRead.deleteMany({ where: entries }), db.discussionEntry.deleteMany({ where: { discussionId: d.id } }), db.discussion.delete({ where: { id: d.id } }),
    ...(d.assignmentId ? dropAssignment(d.assignmentId) : []),
  ]);
}

// A post or a reply. Students post only when the discussion is open; nobody posts once it is closed.
export async function postEntry(x: { sectionId: number; discussionId: number; userId: number; parentId: number | null; bodyHtml: string; anonymous: boolean; fileId: number | null; now: Date }) {
  const d = await findDiscussion(x.sectionId, x.discussionId);
  const who = await member(x.sectionId, x.userId);
  if (!who) throw new Error("You are not in this course.");
  if (!who.staff && (await contentLocked(x.sectionId, x.userId, x.now, "discussion", d.id))) throw new Error("This discussion is locked: it is in a module that is not open for you yet.");
  const state = discussionState(d, x.now);
  if (state === "closed") throw new Error("This discussion is closed.");
  if (state !== "open") throw notFound();
  if (!plain(x.bodyHtml) && !x.fileId) throw new Error("Write something before you post.");
  checkLength(null, x.bodyHtml);
  if (x.fileId && !(await db.file.findFirst({ where: { id: x.fileId, ownerId: x.userId, sectionId: x.sectionId } }))) throw new Error("That attachment was not found. Upload it again.");

  if (x.parentId != null) {
    const parent = await db.discussionEntry.findFirst({ where: { id: x.parentId, discussionId: d.id, deleted: false } });
    if (!parent) throw new Error("That post was not found.");
    const hasPosted = (await db.discussionEntry.count({ where: { discussionId: d.id, authorId: x.userId, deleted: false } })) > 0;
    if (!canSeeOthers({ mustReplyFirst: d.mustReplyFirst, isStaff: who.staff, hasPosted })) throw new Error("Add your own post first before replying.");
  }
  const entry = await db.discussionEntry.create({
    data: { discussionId: d.id, parentId: x.parentId, authorId: x.userId, bodyHtml: x.bodyHtml, fileId: x.fileId, anonymous: d.anonymous === "partial" && !who.staff && x.anonymous, createdAt: x.now },
  });

  // Graded: a student's first post is their submission (one attempt holding that post). Later posts add no attempt and never undo a grade.
  if (d.assignmentId && !who.staff) {
    const sub = await db.submission.upsert({ where: { assignmentId_userId: { assignmentId: d.assignmentId, userId: x.userId } }, update: {}, create: { assignmentId: d.assignmentId, userId: x.userId, status: "submitted", submittedAt: x.now } });
    if (!(await db.submissionAttempt.count({ where: { submissionId: sub.id } }))) {
      await db.$transaction([
        db.submissionAttempt.create({ data: { submissionId: sub.id, attempt: 1, bodyText: plain(x.bodyHtml) || null, fileId: x.fileId } }),
        db.submission.update({ where: { id: sub.id }, data: { submittedAt: x.now, ...(sub.status === "graded" ? {} : { status: "submitted" }) } }),
      ]);
    }
  }
  return entry;
}

export async function editEntry(x: { sectionId: number; entryId: number; userId: number; bodyHtml: string; now: Date }) {
  const e = await entryIn(x.sectionId, x.entryId);
  if (e.authorId !== x.userId) throw new Error("You can only edit your own posts.");
  if (e.deleted) throw new Error("That post was deleted.");
  if (discussionState(e.discussion, x.now) === "closed") throw new Error("This discussion is closed.");
  if (!plain(x.bodyHtml)) throw new Error("A post cannot be empty.");
  checkLength(null, x.bodyHtml);
  await db.discussionEntry.update({ where: { id: e.id }, data: { bodyHtml: x.bodyHtml, editedAt: x.now } });
}

// The author can delete their own post; staff can delete anyone's (that is logged). The post stays as a placeholder while it has replies.
export async function deleteEntry(x: { sectionId: number; entryId: number; userId: number }) {
  const e = await entryIn(x.sectionId, x.entryId);
  const own = e.authorId === x.userId;
  if (!own && !(await member(x.sectionId, x.userId))?.staff) throw new Error("You can only delete your own posts.");
  if (e.deleted) return;
  const wipe = db.discussionEntry.update({ where: { id: e.id }, data: { deleted: true, bodyHtml: "" } });
  if (own) await wipe;
  else await db.$transaction([wipe, db.changeLog.create({ data: { actorId: x.userId, recordType: "discussion_delete", targetUserId: e.authorId, sectionId: x.sectionId, oldValue: `${e.discussion.title}: ${plain(e.bodyHtml).slice(0, 80)}`, newValue: "(deleted)" } })]);
}

export async function toggleLike(x: { sectionId: number; entryId: number; userId: number }) {
  const e = await entryIn(x.sectionId, x.entryId);
  if (!e.discussion.allowLiking) throw new Error("This discussion does not allow liking.");
  if (!(await member(x.sectionId, x.userId))) throw new Error("You are not in this course.");
  if (e.deleted) throw new Error("That post was deleted.");
  const key = { entryId_userId: { entryId: e.id, userId: x.userId } };
  if (await db.discussionLike.findUnique({ where: key })) {
    await db.discussionLike.delete({ where: key });
    return { liked: false };
  }
  await db.discussionLike.create({ data: { entryId: e.id, userId: x.userId } });
  return { liked: true };
}

// A student reports a post: it goes in the change log and the course's teachers get a bell.
export async function reportEntry(x: { sectionId: number; entryId: number; userId: number; reason: string }) {
  if (!x.reason.trim()) throw new Error("Give a reason for the report.");
  const e = await entryIn(x.sectionId, x.entryId);
  if (!(await member(x.sectionId, x.userId))) throw new Error("You are not in this course.");
  const staff = await db.enrollment.findMany({ where: { sectionId: x.sectionId, role: { not: "STUDENT" }, status: "ACTIVE" }, select: { userId: true } });
  const notices = await noticeRows([...new Set(staff.map((s) => s.userId))].map((userId) => ({ userId, kind: "report", title: `Post reported in ${e.discussion.title}`, link: `/courses/${x.sectionId}/discussions/${e.discussionId}` })));
  await db.$transaction([
    db.changeLog.create({ data: { actorId: x.userId, recordType: "discussion_report", targetUserId: e.authorId, sectionId: x.sectionId, oldValue: `${e.discussion.title}: ${plain(e.bodyHtml).slice(0, 80)}`, newValue: "(reported)", reason: x.reason.trim() } }),
    db.notification.createMany({ data: notices }),
  ]);
}

// Ids of posts by other people that this person has not marked as read (deleted posts do not count).
export async function unreadEntryIds(x: { discussionId: number; userId: number }) {
  const rows = await db.discussionEntry.findMany({ where: { discussionId: x.discussionId, deleted: false, authorId: { not: x.userId }, readBy: { none: { userId: x.userId } } }, select: { id: true } });
  return rows.map((r) => r.id);
}

// Mark some posts (or "all") of one discussion read or unread for one person.
export async function setEntriesRead(x: { sectionId: number; discussionId: number; userId: number; entryIds: number[] | "all"; read: boolean }) {
  const d = await findDiscussion(x.sectionId, x.discussionId);
  if (!(await member(x.sectionId, x.userId))) throw new Error("You are not in this course.");
  const ids = x.entryIds === "all"
    ? (await db.discussionEntry.findMany({ where: { discussionId: d.id }, select: { id: true } })).map((e) => e.id)
    : (await db.discussionEntry.findMany({ where: { discussionId: d.id, id: { in: x.entryIds } }, select: { id: true } })).map((e) => e.id);
  if (!x.read) return void (await db.discussionEntryRead.deleteMany({ where: { userId: x.userId, entryId: { in: ids } } }));
  const have = new Set((await db.discussionEntryRead.findMany({ where: { userId: x.userId, entryId: { in: ids } }, select: { entryId: true } })).map((r) => r.entryId));
  await db.discussionEntryRead.createMany({ data: ids.filter((id) => !have.has(id)).map((entryId) => ({ entryId, userId: x.userId })) });
}

// loadFile: a file attached to a post may be opened by anyone who can view that course, while the post is not deleted.
export async function canOpenDiscussionFile(fileId: number, userId: number) {
  const e = await db.discussionEntry.findFirst({ where: { fileId, deleted: false }, select: { discussion: { select: { sectionId: true, published: true } } } });
  return !!e && e.discussion.published && !!(await member(e.discussion.sectionId, userId));
}
