import { notFound, redirect } from "next/navigation";
import { datesFor, demoNow, studentStatus, submitBlock } from "@/lib/assignment";
import { groupIdsOf } from "@/lib/assignment-data";
import { authorize, sectionTarget } from "@/lib/authorize";
import { db } from "@/lib/db";
import { listDrive } from "@/lib/drive-data";
import { getToday } from "@/lib/demo-clock";
import { contentLocked } from "@/lib/modules-data";
import { can } from "@/lib/permissions";
import { latestAssessment, toCriteria } from "@/lib/rubrics-data";

// The Assignments tab. Staff see every group and every assignment (drafts too); a student sees only published ones,
// with their own due date (an override can differ) and their own score.
export async function loadAssignments(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const canEdit = can(actor, "content.edit", target);
  const now = demoNow(await getToday());
  const [groups, assignments] = await Promise.all([
    db.assignmentGroup.findMany({ where: { sectionId }, orderBy: { position: "asc" } }),
    db.assignment.findMany({ where: { sectionId, ...(canEdit ? {} : { published: true }) }, include: { overrides: true }, orderBy: [{ dueAt: "asc" }, { id: "asc" }] }),
  ]);
  const mine = canEdit ? [] : await db.submission.findMany({ where: { userId: actor.id, assignment: { sectionId } }, include: { gradeEntries: { orderBy: { id: "desc" }, take: 1 } } });
  const mySub = new Map(mine.map((s) => [s.assignmentId, s]));
  const myGroups = canEdit ? [] : await groupIdsOf(sectionId, actor.id);

  const items = assignments.map((a) => {
    const dates = canEdit ? a : datesFor(a, a.overrides, actor.id, myGroups);
    const sub = mySub.get(a.id);
    return {
      id: a.id, title: a.title, points: a.points, groupId: a.groupId, published: a.published, dueAt: dates.dueAt, availableFrom: dates.availableFrom,
      ...(canEdit ? {} : { status: studentStatus({ dates, now, submittedAt: sub?.submittedAt ?? null, graded: sub?.status === "graded", excused: sub?.excused ?? false }), score: sub?.status === "graded" ? sub.gradeEntries[0]?.score ?? null : null }),
    };
  });
  return { sectionId, canEdit, now, groups: groups.map((g) => ({ id: g.id, name: g.name, weight: g.weight })), items };
}

// One assignment, as the person opening it sees it. A student gets only their own attempts, score and comments.
export async function loadAssignment(sectionId: number, assignmentId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const canEdit = can(actor, "content.edit", target);
  const a = await db.assignment.findFirst({ where: { id: assignmentId, sectionId }, include: { overrides: true, group: true } });
  if (!a || (!a.published && !canEdit)) notFound();
  const now = demoNow(await getToday());
  if (!canEdit && (await contentLocked(sectionId, actor.id, now, "assignment", a.id))) redirect(`/courses/${sectionId}/modules`); // in a module that is not open yet
  const [rubric, discussion, quiz] = await Promise.all([
    a.rubricId ? db.rubric.findUnique({ where: { id: a.rubricId }, include: { criteria: { orderBy: { position: "asc" } } } }) : null,
    a.submissionTypes === "discussion" ? db.discussion.findFirst({ where: { assignmentId: a.id, sectionId }, select: { id: true } }) : null, // a graded discussion is answered in the discussion
    db.quiz.findFirst({ where: { assignmentId: a.id, sectionId }, select: { id: true } }), // a quiz is taken on its own page
  ]);
  const base = {
    id: a.id, title: a.title, bodyHtml: a.bodyHtml, points: a.points, types: a.submissionTypes.split(","), allowedAttempts: a.allowedAttempts, displayGradeAs: a.displayGradeAs, published: a.published, group: a.group?.name ?? null,
    rubric: rubric && { title: rubric.title, forGrading: a.rubricForGrading, criteria: toCriteria(rubric.criteria) }, discussionId: discussion?.id ?? null, quizId: quiz?.id ?? null,
  };
  if (canEdit) return { ...base, sectionId, canEdit, dueAt: a.dueAt, availableFrom: a.availableFrom, availableUntil: a.availableUntil, mine: null };

  const dates = datesFor(a, a.overrides, actor.id, await groupIdsOf(sectionId, actor.id));
  const sub = await db.submission.findUnique({
    where: { assignmentId_userId: { assignmentId: a.id, userId: actor.id } },
    include: { attempts: { orderBy: { attempt: "asc" } }, comments: { orderBy: { id: "asc" } }, gradeEntries: { orderBy: { id: "desc" }, take: 1 } },
  });
  const authors = await db.user.findMany({ where: { id: { in: sub?.comments.map((c) => c.authorId) ?? [] } }, select: { id: true, name: true } });
  const fileIds = [...(sub?.attempts.map((x) => x.fileId) ?? []), ...(sub?.comments.map((c) => c.fileId) ?? [])].filter((f): f is number => f != null);
  const files = await db.file.findMany({ where: { id: { in: fileIds } }, select: { id: true, name: true, mime: true } });
  const driveIds = (sub?.attempts.map((x) => x.driveFileId) ?? []).filter((f): f is number => f != null);
  const [driveNames, drive] = await Promise.all([db.driveFile.findMany({ where: { id: { in: driveIds } }, select: { id: true, name: true } }), listDrive(sectionId, actor.id)]);
  const graded = sub?.status === "graded";
  const assessed = sub ? await latestAssessment(sub.id) : null;
  return {
    ...base, sectionId, canEdit, ...dates,
    mine: {
      status: studentStatus({ dates, now, submittedAt: sub?.submittedAt ?? null, graded, excused: sub?.excused ?? false }),
      blocked: actor.preview != null ? "Student View is a preview. Nothing can be submitted here." : submitBlock({ dates, now, attemptsUsed: sub?.attempts.length ?? 0, allowedAttempts: a.allowedAttempts }),
      score: graded ? sub?.gradeEntries[0]?.score ?? null : null,
      attempts: (sub?.attempts ?? []).map((x) => ({ attempt: x.attempt, bodyText: x.bodyText, url: x.url, file: files.find((f) => f.id === x.fileId) ?? null, driveFile: driveNames.find((f) => f.id === x.driveFileId)?.name ?? null, similarityPct: x.similarityPct, at: x.createdAt })),
      comments: (sub?.comments ?? []).map((c) => ({ id: c.id, author: authors.find((u) => u.id === c.authorId)?.name ?? "Teacher", body: c.body, file: files.find((f) => f.id === c.fileId) ?? null, at: c.createdAt })),
      submittedAt: sub?.submittedAt ?? null,
      drive: [...drive.shared.map((f) => ({ id: f.id, name: `${f.name} (shared with this course)` })), ...drive.mine.map((f) => ({ id: f.id, name: f.name }))],
      assessment: graded || !a.rubricForGrading ? assessed && { scores: assessed.scores, comments: assessed.comments } : null, // a rubric that sets the grade is shown once the work is graded
    },
  };
}

// The edit form: the assignment (or blanks for a new one), the groups to pick from, and the students for "Assign To".
export async function loadAssignmentForm(sectionId: number, assignmentId: number | null) {
  const target = await sectionTarget(sectionId);
  await authorize("content.edit", target);
  const a = assignmentId ? await db.assignment.findFirst({ where: { id: assignmentId, sectionId }, include: { overrides: true } }) : null;
  if (assignmentId && !a) notFound();
  if (a?.submissionTypes === "discussion") {
    const d = await db.discussion.findFirst({ where: { assignmentId: a.id, sectionId }, select: { id: true } });
    if (d) redirect(`/courses/${sectionId}/discussions/${d.id}/edit`); // a graded discussion is edited as a discussion
  }
  if (a) {
    const q = await db.quiz.findFirst({ where: { assignmentId: a.id, sectionId }, select: { id: true } });
    if (q) redirect(`/courses/${sectionId}/quizzes/${q.id}/edit`); // a quiz's assignment is edited as a quiz
  }
  const [groups, students, rubrics] = await Promise.all([
    db.assignmentGroup.findMany({ where: { sectionId }, orderBy: { position: "asc" } }),
    db.enrollment.findMany({ where: { sectionId, role: "STUDENT", status: "ACTIVE" }, include: { user: { select: { id: true, name: true, profile: { select: { rollNo: true } } } } } }),
    db.rubric.findMany({ where: { sectionId }, orderBy: { title: "asc" }, select: { id: true, title: true } }),
  ]);
  const people = students.map((s) => ({ id: s.userId, label: `${s.user.name} (${s.user.profile?.rollNo ?? s.userId})` })).sort((x, y) => x.label.localeCompare(y.label));
  return {
    sectionId, id: a?.id ?? null, groups: groups.map((g) => ({ id: g.id, name: g.name })), people, rubrics,
    value: a
      ? { title: a.title, bodyHtml: a.bodyHtml, points: a.points, groupId: a.groupId, displayGradeAs: a.displayGradeAs, types: a.submissionTypes.split(","), allowedAttempts: a.allowedAttempts, peerReview: a.peerReview, anonymousGrading: a.anonymousGrading, rubricId: a.rubricId, rubricForGrading: a.rubricForGrading, published: a.published, dueAt: a.dueAt?.toISOString() ?? "", availableFrom: a.availableFrom?.toISOString() ?? "", availableUntil: a.availableUntil?.toISOString() ?? "",
          overrides: a.overrides.filter((o) => o.userId != null).map((o) => ({ userId: o.userId!, dueAt: o.dueAt?.toISOString() ?? "", availableFrom: o.availableFrom?.toISOString() ?? "", availableUntil: o.availableUntil?.toISOString() ?? "" })) }
      : { title: "", bodyHtml: "", points: 10, groupId: groups[0]?.id ?? null, displayGradeAs: "points", types: ["file"], allowedAttempts: null as number | null, peerReview: false, anonymousGrading: false, rubricId: null as number | null, rubricForGrading: false, published: false, dueAt: "", availableFrom: "", availableUntil: "", overrides: [] as { userId: number; dueAt: string; availableFrom: string; availableUntil: string }[] },
  };
}
