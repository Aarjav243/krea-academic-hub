import { notFound } from "next/navigation";
import { authorize, sectionTarget } from "@/lib/authorize";
import { db } from "@/lib/db";
import { questionPoints } from "@/lib/quizzes";
import { toQ } from "@/lib/quizzes-data";
import { latestAssessment, toCriteria } from "@/lib/rubrics-data";
import { listStudio } from "@/lib/studio-data";

// SpeedGrader: one assignment, every student in the course, and the student the grader has open.
// Staff only. With anonymous grading on, the names never leave the server: students are "Student 1", "Student 2" ...
export async function loadSpeedGrader(sectionId: number, assignmentId: number, studentId: number | null) {
  const actor = await authorize("grade.write", await sectionTarget(sectionId));
  const a = await db.assignment.findFirst({ where: { id: assignmentId, sectionId } });
  if (!a) notFound();

  const [enrolled, subs] = await Promise.all([
    db.enrollment.findMany({ where: { sectionId, role: "STUDENT", status: "ACTIVE" }, include: { user: { select: { id: true, name: true, profile: { select: { rollNo: true } } } } }, orderBy: { userId: "asc" } }),
    db.submission.findMany({ where: { assignmentId }, include: { attempts: { select: { id: true } }, gradeEntries: { orderBy: { id: "desc" }, take: 1 } } }),
  ]);
  const subOf = new Map(subs.map((s) => [s.userId, s]));
  const students = enrolled
    .map((e, i) => {
      const s = subOf.get(e.userId);
      return {
        id: e.userId, label: a.anonymousGrading ? `Student ${i + 1}` : e.user.name, rollNo: a.anonymousGrading ? "" : e.user.profile?.rollNo ?? "",
        state: s?.status === "graded" ? "graded" : s?.attempts.length ? "submitted" : "none", submittedAt: s?.submittedAt ?? null, score: s?.gradeEntries[0]?.score ?? null,
      };
    })
    .sort((x, y) => x.label.localeCompare(y.label, undefined, { numeric: true }));

  const pick = students.find((s) => s.id === studentId) ?? students[0] ?? null;
  const [rubric, discussion, quiz] = await Promise.all([
    a.rubricId ? db.rubric.findUnique({ where: { id: a.rubricId }, include: { criteria: { orderBy: { position: "asc" } } } }) : null,
    db.discussion.findFirst({ where: { assignmentId, sectionId }, select: { id: true } }), // a graded discussion's work is its posts
    db.quiz.findFirst({ where: { assignmentId, sectionId }, include: { questions: { orderBy: [{ position: "asc" }, { id: "asc" }] } } }), // a quiz's work is its attempts
  ]);
  const quizQuestions = (quiz?.questions ?? []).map(toQ).filter((q) => q.type !== "group" && q.type !== "text_only");
  const head = {
    sectionId, studio: (await listStudio(sectionId, actor.id)).map((m) => ({ id: m.id, title: m.title })), assignment: { id: a.id, title: a.title, points: a.points, anonymous: a.anonymousGrading }, students, discussionId: discussion?.id ?? null,
    quiz: quiz && { id: quiz.id, kind: quiz.kind as "classic" | "new", questions: quizQuestions.map((q, i) => ({ id: q.id, label: `Question ${i + 1} (${questionPoints(q)} pts)` })) },
    rubric: rubric && { id: rubric.id, title: rubric.title, forGrading: a.rubricForGrading, criteria: toCriteria(rubric.criteria) },
  };
  if (!pick) return { ...head, selected: null };

  const sub = subOf.get(pick.id)
    ? await db.submission.findUniqueOrThrow({ where: { id: subOf.get(pick.id)!.id }, include: { attempts: { orderBy: { attempt: "asc" } }, comments: { orderBy: { id: "asc" } } } })
    : null;
  const assessed = sub ? await latestAssessment(sub.id) : null;
  const quizAttempts = quiz ? await db.quizAttempt.findMany({ where: { quizId: quiz.id, userId: pick.id, finishedAt: { not: null } }, orderBy: { attempt: "asc" } }) : [];
  const history = await db.changeLog.findMany({ where: { recordType: "grade", sectionId, targetUserId: pick.id, newValue: { startsWith: `${a.title}: ` } }, orderBy: { id: "desc" } });
  const fileIds = [...(sub?.attempts.map((x) => x.fileId) ?? []), ...(sub?.comments.map((c) => c.fileId) ?? [])].filter((f): f is number => f != null);
  const driveIds = (sub?.attempts.map((x) => x.driveFileId) ?? []).filter((f): f is number => f != null);
  const [files, driveNames, people] = await Promise.all([
    db.file.findMany({ where: { id: { in: fileIds } }, select: { id: true, name: true, mime: true } }),
    db.driveFile.findMany({ where: { id: { in: driveIds } }, select: { id: true, name: true } }),
    db.user.findMany({ where: { id: { in: [...(sub?.comments.map((c) => c.authorId) ?? []), ...history.map((h) => h.actorId)] } }, select: { id: true, name: true } }),
  ]);
  const file = (id: number | null) => files.find((f) => f.id === id) ?? null;
  const who = (id: number) => people.find((u) => u.id === id)?.name ?? "Teacher";
  const value = (v: string | null) => (v == null ? null : v.slice(a.title.length + 2)); // "Assignment 3: 8" -> "8"

  return {
    ...head,
    selected: {
      ...pick,
      attempts: (sub?.attempts ?? []).map((x) => ({ attempt: x.attempt, bodyText: x.bodyText, url: x.url, file: file(x.fileId), driveFile: driveNames.find((f) => f.id === x.driveFileId)?.name ?? null, similarityPct: x.similarityPct, at: x.createdAt })),
      comments: (sub?.comments ?? []).map((c) => ({ id: c.id, author: who(c.authorId), body: c.body, file: file(c.fileId), at: c.createdAt })),
      assessment: assessed && { scores: assessed.scores, comments: assessed.comments },
      quizAttempts: quizAttempts.map((x) => ({ id: x.id, attempt: x.attempt, score: x.score, fudge: x.fudge, at: x.finishedAt! })),
      history: history.map((h) => ({ id: h.id, at: h.createdAt, by: who(h.actorId), old: value(h.oldValue), new: value(h.newValue), reason: h.reason })),
    },
  };
}
