import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth";
import { db } from "@/lib/db";
import { getToday } from "@/lib/demo-clock";
import { inFolder, preview, type Folder } from "@/lib/inbox";
import { listThreads, reachableIds, readThread } from "@/lib/inbox-data";

const MAX_PEOPLE = 300; // ponytail: the whole list goes to the page and is filtered there; a search box on the server if a school-size list is ever needed

// The Inbox page: the list for one folder (with search and a course filter) and, when `open` is given, that conversation.
// `to` opens the new-message box with that person filled in, if they are someone this person may message.
// In Student View (a teacher looking as a student) the Inbox is empty and nothing is marked read.
export async function loadInbox(o: { folder: Folder; q: string; course: number | null; open: number | null; to?: number | null }) {
  // public: any signed-in person sees only the conversations they are in
  const actor = await getActor();
  if (!actor) redirect("/login");
  const canWrite = actor.preview == null;
  const today = await getToday();
  const isAdmin = actor.siteRoles.some((r) => r.kind === "ADMIN");

  const [rows, sections, reach] = await Promise.all([
    canWrite ? listThreads({ userId: actor.id }) : [],
    db.section.findMany({ where: { id: { in: actor.enrollments.map((e) => e.sectionId) }, term: { startDate: { lte: today }, endDate: { gte: today } } }, include: { course: true } }), // this term only, like the left rail
    canWrite ? reachableIds(actor.id, isAdmin) : new Set<number>(),
  ]);
  const code = new Map(sections.map((s) => [s.id, `${s.course.code}(${s.letter})`]));
  const thread = canWrite && o.open != null ? await readThread({ conversationId: o.open, userId: actor.id }) : null;
  for (const r of rows) if (r.id === thread?.id) r.unread = false; // the list was read before opening marked it read

  const names = new Map((await db.user.findMany({ where: { id: { in: [...new Set([...rows.flatMap((r) => [...r.memberIds, r.lastAuthorId]), ...(thread?.memberIds ?? []), ...(thread?.messages.map((m) => m.authorId) ?? [])])] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const people = (await db.user.findMany({ where: { id: { in: [...reach].slice(0, MAX_PEOPLE) } }, select: { id: true, name: true }, orderBy: { name: "asc" } }));
  const files = new Map((await db.file.findMany({ where: { id: { in: (thread?.messages ?? []).flatMap((m) => m.fileIds.split(",").filter(Boolean).map(Number)) } }, select: { id: true, name: true } })).map((f) => [f.id, f.name]));

  const q = o.q.trim().toLowerCase();
  const threads = rows
    .filter((t) => inFolder(t, o.folder) && (o.course == null || t.sectionId === o.course))
    .map((t) => ({ ...t, people: t.memberIds.map((id) => names.get(id) ?? "Someone"), snippet: preview(t.lastBody), course: t.sectionId == null ? null : code.get(t.sectionId) ?? null }))
    .filter((t) => !q || `${t.subject} ${t.snippet} ${t.people.join(" ")}`.toLowerCase().includes(q));

  return {
    folder: o.folder, q: o.q, course: o.course, canWrite, meId: actor.id,
    unread: rows.filter((t) => t.unread && !t.archived).length,
    courses: [...code.entries()].map(([sectionId, c]) => ({ sectionId, code: c })).sort((a, b) => a.code.localeCompare(b.code)),
    people, threads, to: o.to != null && people.some((p) => p.id === o.to) ? o.to : null,
    open: thread && {
      id: thread.id, subject: thread.subject, starred: thread.starred, archived: thread.archived,
      course: thread.sectionId == null ? null : code.get(thread.sectionId) ?? null,
      people: thread.memberIds.filter((id) => id !== actor.id).map((id) => names.get(id) ?? "Someone"),
      messages: thread.messages.map((m) => ({
        id: m.id, author: names.get(m.authorId) ?? "Someone", mine: m.authorId === actor.id, createdAt: m.createdAt, body: m.body,
        files: m.fileIds.split(",").filter(Boolean).map((id) => ({ id: Number(id), name: files.get(Number(id)) ?? "file" })),
      })),
    },
  };
}
