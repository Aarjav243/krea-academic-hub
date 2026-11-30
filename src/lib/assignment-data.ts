import { datesFor, submitBlock, type Override } from "./assignment";
import { db } from "./db";
import { notify } from "./notify";
import { contentLocked } from "./modules-data";
import { checkDriveFile } from "./drive-data";
import { checkLength } from "./text-limits";

export const SUBMISSION_TYPES = ["file", "text", "url"] as const;

export type AssignmentFields = {
  title: string; bodyHtml: string; points: number; submissionTypes: string[]; allowedAttempts: number | null;
  dueAt: Date | null; availableFrom: Date | null; availableUntil: Date | null;
  groupId?: number | null; displayGradeAs?: string; peerReview?: boolean; anonymousGrading?: boolean;
  rubricId?: number | null; rubricForGrading?: boolean; // left out = unchanged
};

export async function groupIdsOf(sectionId: number, userId: number): Promise<number[]> {
  const groups = await db.group.findMany({ where: { sectionId } });
  return groups.filter((g) => g.memberIds.split(",").includes(String(userId))).map((g) => g.id);
}

// Create or change an assignment. Students are told (an in-site notification) when it is published for the first time,
// or when the teacher ticks Notify on a change to one that is already published. Overrides are replaced as a set.
export async function saveAssignment(x: { sectionId: number; id?: number; actorId: number; fields: AssignmentFields; overrides: Override[]; publish: boolean; notify: boolean }) {
  const f = x.fields;
  if (!f.title.trim()) throw new Error("Give the assignment a title.");
  checkLength(f.title, f.bodyHtml);
  if (!(f.points >= 0)) throw new Error("Points must be 0 or more.");
  if (f.allowedAttempts != null && f.allowedAttempts < 1) throw new Error("Attempts must be at least 1.");
  if (f.dueAt && f.availableFrom && f.dueAt < f.availableFrom) throw new Error("The due date cannot be before the assignment opens.");
  const before = x.id ? await db.assignment.findFirst({ where: { id: x.id, sectionId: x.sectionId } }) : null;
  if (x.id && !before) throw new Error("That assignment was not found in this course.");

  if (f.rubricId && !(await db.rubric.findFirst({ where: { id: f.rubricId, sectionId: x.sectionId } }))) throw new Error("That rubric was not found in this course.");
  const rubric = f.rubricId === undefined ? {} : { rubricId: f.rubricId, rubricForGrading: !!f.rubricId && !!f.rubricForGrading };

  const data = {
    title: f.title.trim(), bodyHtml: f.bodyHtml, points: f.points, submissionTypes: f.submissionTypes.join(","), allowedAttempts: f.allowedAttempts,
    dueAt: f.dueAt, availableFrom: f.availableFrom, availableUntil: f.availableUntil, published: x.publish,
    groupId: f.groupId ?? null, displayGradeAs: f.displayGradeAs ?? "points", peerReview: f.peerReview ?? false, anonymousGrading: f.anonymousGrading ?? false,
    ...rubric,
  };
  const saved = before ? await db.assignment.update({ where: { id: before.id }, data }) : await db.assignment.create({ data: { ...data, sectionId: x.sectionId } });

  await db.assignmentOverride.deleteMany({ where: { assignmentId: saved.id } });
  if (x.overrides.length) await db.assignmentOverride.createMany({ data: x.overrides.map((o) => ({ assignmentId: saved.id, userId: o.userId, groupId: o.groupId, dueAt: o.dueAt, availableFrom: o.availableFrom, availableUntil: o.availableUntil })) });

  if (x.publish && (!before?.published || x.notify)) {
    const course = await db.section.findUniqueOrThrow({ where: { id: x.sectionId }, include: { course: true } });
    const students = await db.enrollment.findMany({ where: { sectionId: x.sectionId, role: "STUDENT", status: "ACTIVE" }, select: { userId: true } });
    const title = `${before?.published ? "Assignment changed" : "New assignment"}: ${saved.title} (${course.course.code})`;
    await notify(students.map((s) => ({ userId: s.userId, kind: "new_assignment", title, link: `/courses/${x.sectionId}/assignments/${saved.id}` })));
  }
  return saved;
}

const plain = (html: string) => html.replace(/<[^>]*>|&nbsp;/g, " ").trim();

// A student hands in work: a new attempt on their submission. The newest attempt is the one graders see; an earlier score stays in the history.
export async function submitWork(x: { assignmentId: number; userId: number; now: Date; bodyText?: string | null; url?: string | null; fileId?: number | null; driveFileId?: number | null }) {
  const a = await db.assignment.findUniqueOrThrow({ where: { id: x.assignmentId }, include: { overrides: true } });
  const enrolled = await db.enrollment.findFirst({ where: { sectionId: a.sectionId, userId: x.userId, role: "STUDENT", status: "ACTIVE" } });
  if (!enrolled) throw new Error("You are not a student in this course.");
  if (!a.published) throw new Error("This assignment is not published.");
  if (await contentLocked(a.sectionId, x.userId, x.now, "assignment", a.id)) throw new Error("This assignment is locked: it is in a module that is not open for you yet.");

  const allowed = a.submissionTypes.split(",");
  const text = x.bodyText && plain(x.bodyText) ? x.bodyText : null;
  const url = x.url?.trim() || null;
  if (!text && !url && !x.fileId && !x.driveFileId) throw new Error("Add your work before you submit.");
  if ((text && !allowed.includes("text")) || (url && !allowed.includes("url")) || ((x.fileId || x.driveFileId) && !allowed.includes("file"))) throw new Error("That kind of submission is not allowed for this assignment.");
  if (url && !/^https?:\/\//i.test(url)) throw new Error("A link must start with http:// or https://.");
  if (x.driveFileId) await checkDriveFile(x.driveFileId, x.userId, a.sectionId);

  const sub = await db.submission.findUnique({ where: { assignmentId_userId: { assignmentId: a.id, userId: x.userId } }, include: { _count: { select: { attempts: true } } } });
  const dates = datesFor(a, a.overrides, x.userId, await groupIdsOf(a.sectionId, x.userId));
  const block = submitBlock({ dates, now: x.now, attemptsUsed: sub?._count.attempts ?? 0, allowedAttempts: a.allowedAttempts });
  if (block) throw new Error(block);

  const attempt = (sub?._count.attempts ?? 0) + 1;
  const submission = sub
    ? await db.submission.update({ where: { id: sub.id }, data: { status: "submitted", submittedAt: x.now } })
    : await db.submission.create({ data: { assignmentId: a.id, userId: x.userId, status: "submitted", submittedAt: x.now } });
  await db.submissionAttempt.create({
    data: { submissionId: submission.id, attempt, bodyText: text, url, fileId: x.fileId ?? null, driveFileId: x.driveFileId ?? null, similarityPct: (text || x.fileId) && Math.random() < 0.5 ? Math.floor(Math.random() * 26) : null }, // the badge is fake
  });
  return { attempt, submissionId: submission.id };
}

export async function saveGroup(x: { sectionId: number; id?: number; name: string; weight: number }) {
  if (!x.name.trim()) throw new Error("Give the group a name.");
  if (!(x.weight >= 0 && x.weight <= 100)) throw new Error("A weight is a percent from 0 to 100.");
  if (x.id) {
    const g = await db.assignmentGroup.findFirst({ where: { id: x.id, sectionId: x.sectionId } });
    if (!g) throw new Error("That group was not found in this course.");
    return db.assignmentGroup.update({ where: { id: g.id }, data: { name: x.name.trim(), weight: x.weight } });
  }
  const position = await db.assignmentGroup.count({ where: { sectionId: x.sectionId } });
  return db.assignmentGroup.create({ data: { sectionId: x.sectionId, name: x.name.trim(), weight: x.weight, position } });
}
