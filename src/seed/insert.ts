// Writes the plan to the database, and handles the saved snapshot that "Reset demo data" copies back.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/credentials";
import { STORAGE_DIR } from "@/lib/storage-dir";
import { DEMO_PASSWORD, demoMode } from "@/lib/demo-accounts";
import { buildDetail } from "./detail";
import { buildDiscussions } from "./discussions";
import { buildQuizzes } from "./quizzes";
import { buildAnnouncements } from "./announcements";
import { buildInboxCalendar } from "./inbox-calendar";
import { buildCourseExtras, SAMPLE_FILES } from "./course-extras";
import { buildModules } from "./modules";
import { buildAccount } from "./account";
import { buildFeedback } from "./feedback";
import { buildFullSection } from "./registration";
import { buildTools } from "./tools";
import { buildPlan, DEMO_TODAY } from "./plan";

const livePath = () => (process.env.DATABASE_URL ?? "file:./prisma/dev.db").replace(/^file:/, "");
const snapshotDir = () => process.env.SNAPSHOT_DIR ?? "prisma/snapshot";
const snapshotFile = () => join(snapshotDir(), "seeded.db");
const hashFile = () => join(snapshotDir(), "seeded.hash");

// The snapshot is stale when the seed code or the schema changed since it was saved.
const SEED_SOURCES = ["src/seed/catalog.ts", "src/seed/plan.ts", "src/seed/detail.ts", "src/seed/modules.ts", "src/seed/announcements.ts", "src/seed/inbox-calendar.ts", "src/seed/discussions.ts", "src/seed/quizzes.ts", "src/seed/course-extras.ts", "src/seed/account.ts", "src/seed/feedback.ts", "src/seed/registration.ts", "src/seed/tools.ts", "src/seed/insert.ts", "src/lib/demo-accounts.ts", "prisma/schema.prisma"];
const seedVersion = () => createHash("sha256").update(SEED_SOURCES.map((f) => readFileSync(/*turbopackIgnore: true*/ f, "utf8")).join("\n---\n")).digest("hex");
export const snapshotIsFresh = () => existsSync(snapshotFile()) && existsSync(hashFile()) && readFileSync(hashFile(), "utf8") === seedVersion();

function tableNames(raw: Database.Database, schema = "main") {
  return (raw.prepare(`SELECT name FROM ${schema}.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_prisma%' ESCAPE '\\'`).all() as { name: string }[]).map((r) => r.name);
}

// Raw SQL on purpose: the append-only guard blocks deletes through Prisma, and a reset is the one place that may empty the tables.
function withRaw<T>(fn: (raw: Database.Database) => T): T {
  const raw = new Database(livePath());
  try {
    raw.pragma("foreign_keys = OFF");
    return fn(raw);
  } finally {
    raw.close();
  }
}

// Every path that empties the tables goes through this, so a real (non-demo) launch can never be wiped by a button, a script or `npm run demo`.
function needDemoMode() {
  if (!demoMode()) throw new Error("Resetting data is switched off. Set DEMO_MODE=1 only on a demo copy.");
}

function wipeAll() {
  needDemoMode();
  withRaw((raw) =>
    raw.transaction(() => {
      for (const t of tableNames(raw)) raw.exec(`DELETE FROM "${t}"`);
      raw.exec("DELETE FROM sqlite_sequence");
    })(),
  );
}

async function insert<T>(rows: T[], write: (chunk: T[]) => Promise<unknown>, size = 500) {
  for (let i = 0; i < rows.length; i += size) await write(rows.slice(i, i + size));
}

// Empties the tables and fills them with the made-up school. Takes a few minutes the first time (about half a million biometric punches).
export async function seedDatabase() {
  needDemoMode(); // before the slow build, so a refusal is instant
  const p = buildPlan();
  const d = buildDetail(p);
  wipeAll();
  const passwordHash = await hashPassword(DEMO_PASSWORD); // one hash for everybody; they share the password
  const c = db;
  await insert(p.disciplines, (data) => c.discipline.createMany({ data }));
  await insert(p.users, (data) => c.user.createMany({ data: data.map((u) => ({ ...u, passwordHash })) }));
  await insert(p.siteRoles, (data) => c.siteRole.createMany({ data }));
  await insert(p.programs, (data) => c.program.createMany({ data }));
  await insert(p.profiles, (data) => c.studentProfile.createMany({ data }));
  await insert(p.studentPrograms, (data) => c.studentProgram.createMany({ data }));
  await insert(p.terms, (data) => c.term.createMany({ data: data.map((t) => ({ id: t.id, name: t.name, startDate: t.startDate, endDate: t.endDate })) }));
  await insert(p.courses, (data) => c.course.createMany({ data: data.map((x) => ({ id: x.id, code: x.code, crossCode: x.crossCode, title: x.title, credits: x.credits, disciplineId: x.disciplineId })) }));
  await insert(p.tags, (data) => c.courseProgramTag.createMany({ data }));
  await insert(p.prerequisites, (data) => c.prerequisite.createMany({ data }));
  await insert(p.sections, (data) => c.section.createMany({ data: data.map((s) => ({ id: s.id, courseId: s.courseId, termId: s.termId, code: s.code, letter: s.letter })) }));
  await insert(p.slots, (data) => c.timetableSlot.createMany({ data }));
  await insert(p.enrollments, (data) => c.enrollment.createMany({ data }));
  await insert(p.overloadUses, (data) => c.overloadUse.createMany({ data }));
  await insert(d.sessions, (data) => c.classSession.createMany({ data }));
  await insert(d.punches, (data) => c.biometricPunch.createMany({ data }), 5000);
  await insert(d.attendanceEntries, (data) => c.attendanceEntry.createMany({ data }));
  await insert(d.leaves, (data) => c.leaveRequest.createMany({ data }));
  await insert(d.leaveApprovals, (data) => c.leaveApproval.createMany({ data }));
  await insert(d.assignmentGroups, (data) => c.assignmentGroup.createMany({ data }));
  await insert(d.assignments, (data) => c.assignment.createMany({ data }));
  await insert(d.submissions, (data) => c.submission.createMany({ data }));
  await insert(d.attempts, (data) => c.submissionAttempt.createMany({ data }));
  await insert(d.comments, (data) => c.submissionComment.createMany({ data }));
  await insert(d.gradeEntries, (data) => c.gradeEntry.createMany({ data }));
  await insert(d.finalGrades, (data) => c.finalGradeEntry.createMany({ data }));
  await insert(d.changeLog, (data) => c.changeLog.createMany({ data }));
  const m = buildModules(p, d);
  await insert(m.pages, (data) => c.page.createMany({ data }));
  await insert(m.modules, (data) => c.module.createMany({ data }));
  await insert(m.items, (data) => c.moduleItem.createMany({ data }));
  await insert(m.completions, (data) => c.moduleItemCompletion.createMany({ data }), 2000);
  const ac = buildAccount(p, m);
  await insert(ac.global, (data) => c.globalAnnouncement.createMany({ data }));
  await insert(ac.shared, (data) => c.sharedItem.createMany({ data }));
  const tl = buildTools(p);
  await insert(tl.chat, (data) => c.chatMessage.createMany({ data }));
  await insert(tl.collabs, (data) => c.collaboration.createMany({ data }));
  await insert(tl.members, (data) => c.collaborationMember.createMany({ data }));
  await insert(tl.notes, (data) => c.note.createMany({ data }));
  await insert(tl.liveClasses, (data) => c.liveClass.createMany({ data }));
  await insert(tl.liveRecordings, (data) => c.liveRecording.createMany({ data }));
  await insert(tl.driveFiles, (data) => c.driveFile.createMany({ data }));
  const an = buildAnnouncements(p);
  await insert(an.announcements, (data) => c.announcement.createMany({ data }));
  await insert(an.replies, (data) => c.announcementReply.createMany({ data }));
  const ic = buildInboxCalendar(p);
  await insert(ic.events, (data) => c.calendarEvent.createMany({ data }));
  await insert(ic.conversations, (data) => c.conversation.createMany({ data }));
  await insert(ic.members, (data) => c.conversationMember.createMany({ data }));
  await insert(ic.messages, (data) => c.message.createMany({ data }));
  const ds = buildDiscussions(p);
  await insert(ds.rubrics, (data) => c.rubric.createMany({ data }));
  await insert(ds.criteria, (data) => c.rubricCriterion.createMany({ data }));
  await insert(ds.discussions, (data) => c.discussion.createMany({ data }));
  await insert(ds.entries, (data) => c.discussionEntry.createMany({ data }));
  await insert(ds.likes, (data) => c.discussionLike.createMany({ data }));
  const qz = buildQuizzes(p);
  await insert(qz.quizzes, (data) => c.quiz.createMany({ data }));
  await insert(qz.banks, (data) => c.questionBank.createMany({ data }));
  await insert(qz.questions, (data) => c.quizQuestion.createMany({ data: data as Prisma.QuizQuestionCreateManyInput[] }));
  await insert(qz.attempts, (data) => c.quizAttempt.createMany({ data }));
  const ex = buildCourseExtras(p);
  writeSampleFiles();
  await insert(ex.groups, (data) => c.group.createMany({ data }));
  await insert(ex.folders, (data) => c.folder.createMany({ data }));
  await insert(ex.files, (data) => c.file.createMany({ data }));
  for (const x of an.syllabi) await c.section.update({ where: { id: x.sectionId }, data: { syllabusHtml: x.html } });
  // How attendance turns into marks (intent.md section 8): the story course gives 10 marks at 75%, others vary, some give none.
  const rules: Prisma.AttendanceMarksRuleCreateManyInput[] = [];
  for (const s of p.sections.filter((s) => s.termId === p.currentTermId)) {
    if (s.code === "DATA202_SIASUG 2024-28_T7_A") rules.push({ sectionId: s.id, kind: "ALL_OR_NOTHING", marks: 10, thresholdPct: 75 });
    else if (s.id % 3 === 0) rules.push({ sectionId: s.id, kind: "PER_CLASS", perClass: 0.5, cap: 10 });
    else if (s.id % 3 === 1) rules.push({ sectionId: s.id, kind: "ALL_OR_NOTHING", marks: 5, thresholdPct: 75 });
  }
  await insert(rules, (data) => c.attendanceMarksRule.createMany({ data }));
  const fb = buildFeedback(p);
  await insert(fb.forms, (data) => c.feedbackForm.createMany({ data }));
  await insert(fb.responses, (data) => c.feedbackResponse.createMany({ data }));
  await insert(fb.submitted, (data) => c.feedbackSubmitted.createMany({ data }));
  const full = buildFullSection(p);
  await c.section.update({ where: { id: full.sectionId }, data: { seatLimit: full.seatLimit } });
  await insert(full.studentIds.map((userId) => ({ userId, sectionId: full.sectionId, role: "STUDENT" as const })), (data) => c.enrollment.createMany({ data }));
  await c.registrationWindow.create({ data: p.registrationWindow });
  await c.demoSettings.create({ data: { id: 1, today: DEMO_TODAY } });
}

function writeSampleFiles() {
  mkdirSync(STORAGE_DIR, { recursive: true });
  for (const f of Object.values(SAMPLE_FILES)) writeFileSync(join(STORAGE_DIR, f.path), f.bytes);
}

export function saveSnapshot() {
  mkdirSync(snapshotDir(), { recursive: true });
  rmSync(snapshotFile(), { force: true });
  withRaw((raw) => raw.exec(`VACUUM INTO '${snapshotFile().replace(/'/g, "''")}'`));
  writeFileSync(hashFile(), seedVersion());
}

// Copies every table from the snapshot into the live file inside one transaction. Nobody sees a half-reset site.
export function restoreSnapshot() {
  needDemoMode();
  withRaw((raw) => {
    raw.exec(`ATTACH DATABASE '${snapshotFile().replace(/'/g, "''")}' AS snap`);
    raw.transaction(() => {
      for (const t of tableNames(raw)) {
        raw.exec(`DELETE FROM main."${t}"`);
        // columns by name: a plain SELECT * would put values in the wrong columns if the two files ever list them in another order
        const cols = (raw.prepare(`PRAGMA main.table_info("${t}")`).all() as { name: string }[]).map((c) => `"${c.name}"`).join(", ");
        raw.exec(`INSERT INTO main."${t}" (${cols}) SELECT ${cols} FROM snap."${t}"`);
      }
      raw.exec("DELETE FROM main.sqlite_sequence");
      raw.exec("INSERT INTO main.sqlite_sequence SELECT * FROM snap.sqlite_sequence");
    })();
    raw.exec("DETACH DATABASE snap");
  });
  writeSampleFiles(); // the snapshot holds the database only; the seeded files live in storage/ and may be gone
}

// "Reset demo data": snapshot copy when we have a current one, full seed when we do not.
export async function resetDemo(): Promise<"restored" | "reseeded"> {
  if (snapshotIsFresh()) {
    restoreSnapshot();
    return "restored";
  }
  await seedDatabase();
  saveSnapshot();
  return "reseeded";
}

// `npm run demo`: leave a working database alone, otherwise fill it.
export async function ensureSeeded() {
  const hasData = (await db.user.count()) > 0;
  if (hasData && snapshotIsFresh()) return "kept";
  return resetDemo();
}
