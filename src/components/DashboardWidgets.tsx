"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconAnnouncementLine, IconArrowOpenEndLine, IconArrowOpenStartLine, IconAssignmentLine, IconCheckMarkLine, IconDiscussionLine, IconEyeLine, IconFolderLine, IconGradebookLine, IconMessageLine, IconOffLine } from "@instructure/ui";
import { Button, Checkbox, DateField, Heading, KebabMenu, Modal, TextInput, useToast } from "./ui";
import { Badge, Initials } from "./Badge";
import { markAnnouncementReadAction } from "@/actions/announcements";
import { createEventAction, setTaskDoneAction } from "@/actions/calendar";
import { fmtDate, fmtDateTime, fmtShortDate, fmtTime } from "@/lib/format";
import type { loadDashboard } from "@/data/dashboard";

type Data = Awaited<ReturnType<typeof loadDashboard>>;
type Work = Data["work"][number];
const DAY = 86_400_000;
const list = "m-0 list-none divide-y divide-line p-0";
const pill = "k-focus rounded-lg border border-line bg-card px-3 py-1.5 text-sm font-medium text-ink";

function Widget({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section aria-label={title} className="k-card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-ink">{title}</h2>
        <div className="flex flex-wrap items-center gap-2">{action}</div>
      </div>
      {children}
    </section>
  );
}
const Empty = ({ children }: { children: string }) => <p className="py-2 text-sm text-muted">{children}</p>;

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={pill}>{children}</select>;
}

// A row of buttons where one is pressed (used for the filters and the sidebar tabs).
function Segments<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[] }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-line bg-soft p-0.5">
      {options.map(([k, text]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}
          className={`k-focus rounded-md px-3 py-1 text-xs font-semibold ${value === k ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink"}`}>{text}</button>
      ))}
    </div>
  );
}

// One number tile. The space between number and label keeps the text "1 Due".
function Tile({ n, label, className }: { n: number; label: string; className: string }) {
  return <div className={`rounded-lg px-4 py-3 ${className}`}><span className="block text-2xl font-bold leading-tight">{n}</span>{" "}<span className="text-sm font-semibold">{label}</span></div>;
}

const isDone = (i: Work) => i.state === "submitted" || i.state === "graded";

function WorkRow({ item }: { item: Work }) {
  return (
    <li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand"><IconAssignmentLine /></span>
      <div className="min-w-0 flex-1">
        <Link href={`/courses/${item.sectionId}/assignments/${item.id}`} className="font-semibold text-brand hover:underline">{item.title}</Link>
        <p className="text-sm text-muted">{item.code} · {item.dueAt ? `Due ${fmtDateTime(item.dueAt)}` : "No due date"} · {item.points} pts</p>
      </div>
      {item.state === "missing" && <Badge tone="red">Missing</Badge>}
      {item.state === "submitted" && <Badge tone="blue">Submitted</Badge>}
      {item.state === "graded" && <Badge tone="green">{item.score ?? "–"} / {item.points}</Badge>}
    </li>
  );
}

function CourseWork({ work }: { work: Work[] }) {
  const [course, setCourse] = useState("all");
  const [show, setShow] = useState("todo");
  const [summary, setSummary] = useState(true);
  const courses = [...new Map(work.map((i) => [i.sectionId, i.code])).entries()];
  const mine = course === "all" ? work : work.filter((i) => String(i.sectionId) === course);
  const n = (f: (i: Work) => boolean) => mine.filter(f).length;
  const rows = mine
    .filter((i) => (show === "todo" ? i.state === "due" || i.state === "missing" : show === "submitted" ? isDone(i) : i.state === show))
    .sort((a, b) => (show === "submitted" ? -1 : 1) * ((a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity)))
    .slice(0, 8);
  return (
    <Widget title="Course work" action={
      <>
        <Select label="Course" value={course} onChange={setCourse}>
          <option value="all">All courses</option>
          {courses.map(([id, code]) => <option key={id} value={id}>{code}</option>)}
        </Select>
        <Select label="Status" value={show} onChange={setShow}>
          <option value="todo">To do</option><option value="due">Due</option><option value="missing">Missing</option><option value="submitted">Submitted</option>
        </Select>
      </>
    }>
      <div className="mb-4"><Checkbox variant="toggle" size="small" label="Show summary counts" checked={summary} onChange={() => setSummary(!summary)} /></div>
      {summary && (
        <div className="mb-4 grid grid-cols-3 gap-3">
          <Tile n={n((i) => i.state === "due")} label="Due" className="bg-brand-soft text-brand" />
          <Tile n={n((i) => i.state === "missing")} label="Missing" className="bg-red-50 text-red-700" />
          <Tile n={n(isDone)} label="Submitted" className="bg-green-50 text-green-700" />
        </div>
      )}
      {rows.length ? <ul className={list}>{rows.map((i) => <WorkRow key={i.id} item={i} />)}</ul> : <Empty>{show === "submitted" ? "Nothing submitted yet." : "Nothing to show here."}</Empty>}
    </Widget>
  );
}

const PER_PAGE = 3;

function Announcements({ items }: { items: Data["announcements"] }) {
  const toast = useToast();
  const router = useRouter();
  const [filter, setFilter] = useState<"unread" | "read" | "all">("unread");
  const [page, setPage] = useState(0);
  const [justRead, setJustRead] = useState<number[]>([]);
  const isRead = (a: Data["announcements"][number]) => a.read || justRead.includes(a.id);
  const shown = items.filter((a) => filter === "all" || (filter === "read") === isRead(a));
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const at = Math.min(page, pages - 1);
  const mark = async (a: Data["announcements"][number]) => {
    const r = await markAnnouncementReadAction(a.sectionId, a.id);
    if (r.error) return toast(r.error, "error");
    setJustRead((x) => [...x, a.id]);
    router.refresh();
  };
  return (
    <Widget title="Announcements" action={<Segments label="Show announcements" value={filter} onChange={(v) => { setFilter(v); setPage(0); }} options={[["unread", "Unread"], ["read", "Read"], ["all", "All"]]} />}>
      {shown.length ? (
        <ul className={list}>
          {shown.slice(at * PER_PAGE, (at + 1) * PER_PAGE).map((a) => (
            <li key={a.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
              <Initials name={a.by || a.course} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/courses/${a.sectionId}/announcements/${a.id}`} className={`text-sm text-ink hover:text-brand hover:underline ${isRead(a) ? "font-medium" : "font-bold"}`}>{a.title}</Link>
                  <Badge>{a.course}</Badge>
                </div>
                <p className="text-xs text-muted">Sent by {a.by || "staff"} · {fmtShortDate(a.postAt)}</p>
                {a.preview && <p className="mt-1 line-clamp-2 text-sm text-ink">{a.preview}</p>}
                <Link href={`/courses/${a.sectionId}/announcements/${a.id}`} className="mt-1 inline-block text-sm font-semibold text-brand hover:underline">Read more</Link>
              </div>
              {!isRead(a) && (
                <button type="button" aria-label={`Mark as read: ${a.title}`} onClick={() => mark(a)}
                  className="k-focus mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-brand text-brand hover:bg-brand-soft"><IconCheckMarkLine /></button>
              )}
            </li>
          ))}
        </ul>
      ) : <Empty>{filter === "unread" ? "No unread announcements." : "No announcements."}</Empty>}
      {pages > 1 && (
        <nav aria-label="Announcement pages" className="mt-4 flex items-center justify-center gap-3 text-sm">
          <button type="button" className="k-btn" disabled={at === 0} onClick={() => setPage(at - 1)}>Previous</button>
          <span className="text-muted">Page {at + 1} of {pages}</span>
          <button type="button" className="k-btn" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>Next</button>
        </nav>
      )}
    </Widget>
  );
}

function Grades({ grades }: { grades: Data["grades"] }) {
  const router = useRouter();
  const [hidden, setHidden] = useState<number[]>([]);
  const flip = (id: number) => setHidden((h) => (h.includes(id) ? h.filter((x) => x !== id) : [...h, id]));
  const all = hidden.length === 0;
  return (
    <Widget title="Course grades" action={<Checkbox variant="toggle" size="small" label="Show all grades" checked={all} onChange={() => setHidden(all ? grades.map((g) => g.sectionId) : [])} />}>
      {grades.length ? (
        <ul className="m-0 grid list-none gap-4 p-0" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))" }}>
          {grades.map((g) => {
            const off = hidden.includes(g.sectionId);
            const base = `/courses/${g.sectionId}`;
            return (
              <li key={g.sectionId} className="rounded-xl border border-line p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-3xl font-bold text-ink">{off ? "•••" : g.pct == null ? "–" : `${g.pct}%`}</span>
                  <span className="flex items-center">
                    <button type="button" aria-pressed={off} aria-label={`${off ? "Show" : "Hide"} grade for ${g.name}`} onClick={() => flip(g.sectionId)} className="k-focus grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-soft">{off ? <IconOffLine /> : <IconEyeLine />}</button>
                    <KebabMenu label={`Options for ${g.name}`} items={[{ label: "View Gradebook", onSelect: () => router.push(`${base}/grades`) }, { label: "Go to course", onSelect: () => router.push(base) }]} />
                  </span>
                </div>
                <p className="mt-1 truncate font-semibold text-ink">{g.name}</p>
                <p className="text-xs text-muted">{g.term}</p>
                <p className="mt-3 flex flex-wrap gap-x-3 text-sm font-semibold">
                  <Link href={`${base}/grades`} className="text-brand hover:underline">View Gradebook</Link>
                  <span aria-hidden className="text-line">|</span>
                  <Link href={base} className="text-brand hover:underline">Go to course</Link>
                </p>
                <p className="mt-3 flex gap-1 text-muted">
                  <Link href={`${base}/discussions`} aria-label={`Discussions for ${g.name}`} className="k-focus grid h-8 w-8 place-items-center rounded-full hover:bg-soft"><IconDiscussionLine /></Link>
                  <Link href={`${base}/announcements`} aria-label={`Announcements for ${g.name}`} className="k-focus grid h-8 w-8 place-items-center rounded-full hover:bg-soft"><IconAnnouncementLine /></Link>
                  <Link href={`${base}/files`} aria-label={`Files for ${g.name}`} className="k-focus grid h-8 w-8 place-items-center rounded-full hover:bg-soft"><IconFolderLine /></Link>
                </p>
                {g.next && <p className="mt-2 border-t border-line pt-2 text-xs text-muted">Due: <Link href={`${base}/assignments/${g.next.id}`} className="font-semibold text-brand hover:underline">{g.next.title}</Link>{g.next.dueAt ? `, ${fmtShortDate(g.next.dueAt)}` : ""}</p>}
              </li>
            );
          })}
        </ul>
      ) : <Empty>No grades yet.</Empty>}
    </Widget>
  );
}

function People({ data }: { data: Data }) {
  const [course, setCourse] = useState("all");
  const [role, setRole] = useState("all");
  const courses = [...new Map(data.people.map((p) => [p.sectionId, p.course])).entries()];
  const rows = data.people.filter((p) => (course === "all" || String(p.sectionId) === course) && (role === "all" || p.role === role));
  return (
    <Widget title="People" action={data.people.length > 0 && (
      <>
        <Select label="Course" value={course} onChange={setCourse}>
          <option value="all">All courses</option>
          {courses.map(([id, code]) => <option key={id} value={id}>{code}</option>)}
        </Select>
        <Select label="Role" value={role} onChange={setRole}>
          <option value="all">All roles</option><option value="Teacher">Teacher</option><option value="Teaching Assistant">Teaching Assistant</option>
        </Select>
      </>
    )}>
      <ul className={list}>
        {rows.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <Initials name={p.name} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{p.name}</p>
              <p className="text-sm text-muted">{p.course} · {p.role}</p>
            </div>
            <Link href={`/conversations?to=${p.userId}`} aria-label={`Message ${p.name}`} className="k-focus grid h-9 w-9 place-items-center rounded-full border border-line text-brand hover:bg-soft"><IconMessageLine /></Link>
          </li>
        ))}
        {data.classes.map((c) => (
          <li key={c.sectionId} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
            <p className="min-w-0 truncate text-sm font-semibold text-ink">{c.name}</p>
            <Badge tone="blue">{c.students} students</Badge>
          </li>
        ))}
      </ul>
      {!rows.length && !data.classes.length && <Empty>{data.people.length ? "Nobody matches these filters." : "You are not in any course this term."}</Empty>}
    </Widget>
  );
}

function NeedsGrading({ items }: { items: Data["toGrade"] }) {
  return (
    <Widget title="Needs grading">
      {items.length ? (
        <ul className={list}>
          {items.map((g) => (
            <li key={g.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-800"><IconGradebookLine /></span>
              <div className="min-w-0 flex-1">
                <Link href={`/courses/${g.sectionId}/gradebook/speed_grader?assignment=${g.id}`} className="font-semibold text-brand hover:underline">{g.title}</Link>
                <p className="text-sm text-muted">{g.code}</p>
              </div>
              <Badge tone="amber">{g.count} waiting for a grade</Badge>
            </li>
          ))}
        </ul>
      ) : <Empty>Nothing is waiting for a grade.</Empty>}
    </Widget>
  );
}

// The right-hand column: the streak, then the To-Do list for a day or a week with a progress ring and a few tabs.
function Sidebar({ data }: { data: Data }) {
  const [span, setSpan] = useState<"day" | "week">("week");
  const [step, setStep] = useState(0);
  const [tab, setTab] = useState<"news" | "todo" | "done">("todo");
  const [adding, setAdding] = useState(false);
  const day0 = Math.floor(data.now.getTime() / DAY) * DAY;
  const start = span === "day" ? day0 + step * DAY : day0 - ((new Date(day0).getUTCDay() + 6) % 7) * DAY + step * 7 * DAY;
  const end = start + (span === "day" ? 1 : 7) * DAY;
  const inside = (d: Date | null) => !!d && d.getTime() >= start && d.getTime() < end;
  const mine = data.work.filter((i) => inside(i.dueAt));
  const tasks = data.tasks.filter((t) => inside(t.startsAt));
  const doneN = mine.filter(isDone).length + tasks.filter((t) => t.done).length;
  const total = mine.length + tasks.length;
  const overdue = data.work.filter((i) => i.state === "missing"); // always shown, whichever week is open
  const todo = [
    ...mine.filter((i) => i.state === "due").map((i) => ({ key: `w${i.id}`, at: i.dueAt!, node: <WorkRow item={i} /> })),
    ...tasks.filter((t) => !t.done).map((t) => ({ key: `t${t.id}`, at: t.startsAt, node: <TaskRow task={t} /> })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
  const done = [
    ...mine.filter(isDone).map((i) => ({ key: `w${i.id}`, node: <WorkRow item={i} /> })),
    ...tasks.filter((t) => t.done).map((t) => ({ key: `t${t.id}`, node: <TaskRow task={t} /> })),
  ];
  const unread = data.announcements.filter((a) => !a.read);
  const pct = total ? doneN / total : 0;
  const r = 28;
  return (
    <aside aria-label="Sidebar" className="grid gap-6 xl:sticky xl:top-6">
      <section aria-label="Streak" className="k-card flex items-center gap-4 p-5">
        <span className="text-4xl font-bold text-brand">{data.streak}</span>
        <div><h2 className="text-base font-bold text-ink">Day streak</h2><p className="text-sm text-muted">Days in a row with nothing missed.</p></div>
      </section>
      <section aria-label="To Do" className="k-card p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-ink">To Do</h2>
          <Select label="Range" value={span} onChange={(v) => { setSpan(v as "day" | "week"); setStep(0); }}><option value="day">Day</option><option value="week">Week</option></Select>
        </div>
        <div className="mb-4 flex items-center justify-between gap-2">
          <button type="button" aria-label={`Previous ${span}`} onClick={() => setStep(step - 1)} className="k-focus grid h-8 w-8 place-items-center rounded-full hover:bg-soft"><IconArrowOpenStartLine /></button>
          <span className="text-sm font-semibold text-ink">{span === "day" ? fmtDate(new Date(start)) : `${fmtShortDate(new Date(start))} – ${fmtShortDate(new Date(end - 1))}`}</span>
          <button type="button" aria-label={`Next ${span}`} onClick={() => setStep(step + 1)} className="k-focus grid h-8 w-8 place-items-center rounded-full hover:bg-soft"><IconArrowOpenEndLine /></button>
        </div>
        <div className="mb-4 flex items-center gap-4">
          <svg width="72" height="72" viewBox="0 0 72 72" role="img" aria-label={`${doneN} of ${total} done`}>
            <circle cx="36" cy="36" r={r} fill="none" stroke="var(--line)" strokeWidth="8" />
            <circle cx="36" cy="36" r={r} fill="none" stroke="var(--brand)" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${pct * 2 * Math.PI * r} ${2 * Math.PI * r}`} transform="rotate(-90 36 36)" />
            <text x="36" y="41" textAnchor="middle" className="fill-ink text-sm font-bold">{Math.round(pct * 100)}%</text>
          </svg>
          <p className="text-sm text-muted">{doneN} of {total} done</p>
        </div>
        <Segments label="Sidebar tab" value={tab} onChange={setTab} options={[["news", unread.length ? `Announcements (${unread.length})` : "Announcements"], ["todo", "To-do"], ["done", "Done"]]} />
        <div className="mt-3">
          {tab === "news" && (unread.length
            ? <ul className={list}>{unread.slice(0, 5).map((a) => <li key={a.id} className="py-2.5"><Link href={`/courses/${a.sectionId}/announcements/${a.id}`} className="text-sm font-semibold text-brand hover:underline">{a.title}</Link><p className="text-xs text-muted">{a.course} · {fmtShortDate(a.postAt)}</p></li>)}</ul>
            : <Empty>You are all caught up.</Empty>)}
          {tab === "todo" && (
            <>
              {overdue.length > 0 && <><h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-red-700">Overdue</h3><ul className={`${list} mb-3`}>{overdue.map((i) => <WorkRow key={i.id} item={i} />)}</ul></>}
              {todo.length ? <ul className={list}>{todo.map((t) => <span key={t.key} className="contents">{t.node}</span>)}</ul> : !overdue.length && <Empty>Nothing planned for this time.</Empty>}
            </>
          )}
          {tab === "done" && (done.length ? <ul className={list}>{done.map((t) => <span key={t.key} className="contents">{t.node}</span>)}</ul> : <Empty>Nothing done for this time.</Empty>)}
        </div>
        <button type="button" className="k-btn mt-4 w-full justify-center" onClick={() => setAdding(true)}>+ Add Task</button>
      </section>
      <Modal open={adding} onDismiss={() => setAdding(false)} label="Add task" size="small" shouldCloseOnDocumentClick>
        {adding && <TaskForm now={data.now} onClose={() => setAdding(false)} />}
      </Modal>
    </aside>
  );
}

// A task row with its tick. The tick is saved, so it is still ticked after a reload.
function TaskRow({ task }: { task: Data["tasks"][number] }) {
  const toast = useToast();
  const router = useRouter();
  const flip = async () => {
    const r = await setTaskDoneAction(task.id, !task.done);
    if (r.error) toast(r.error, "error");
    else router.refresh();
  };
  return (
    <li className="flex items-start gap-3 py-3">
      <input type="checkbox" aria-label={`Mark done: ${task.title}`} checked={task.done} onChange={flip} className="k-focus mt-1 h-5 w-5 shrink-0 accent-[var(--brand-strong)]" />
      <div className="min-w-0 flex-1">
        <p className={`font-semibold ${task.done ? "text-muted line-through" : "text-ink"}`}>{task.title}</p>
        <p className="text-sm text-muted">Task · {fmtDateTime(task.startsAt)}</p>
      </div>
    </li>
  );
}

// A task is a personal calendar event, so it also shows on the Calendar page.
function TaskForm({ now, onClose }: { now: Date; onClose: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState(now.toISOString());
  const [error, setError] = useState("");
  const save = async () => {
    if (!title.trim()) return setError("Give the task a title.");
    if (!when) return setError("Pick a date and time.");
    const r = await createEventAction({ sectionId: null, title: title.trim(), details: "", startsAt: when, endsAt: new Date(new Date(when).getTime() + 3_600_000).toISOString(), location: "" });
    if (r.error) return setError(r.error);
    toast(`Task added for ${fmtTime(new Date(when))}.`);
    onClose();
    router.refresh();
  };
  return (
    <>
      <Modal.Header><Heading level="h2">Add task</Heading></Modal.Header>
      <Modal.Body>
        <TextInput layout="stacked" renderLabel="Title" value={title} onChange={(_e, v) => setTitle(v)} />
        <div style={{ marginTop: 12 }}><DateField label="When" value={when} onChange={setWhen} /></div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </Modal.Body>
      <Modal.Footer>
        <Button onClick={onClose} margin="0 x-small 0 0">Cancel</Button>
        <Button color="primary" onClick={save}>Save</Button>
      </Modal.Footer>
    </>
  );
}

export default function Widgets({ data }: { data: Data }) {
  return (
    <div className={`grid items-start gap-6 ${data.isStudent ? "xl:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
      <div className="grid min-w-0 gap-6">
        {data.isStudent && <CourseWork work={data.work} />}
        {data.classes.length > 0 && <NeedsGrading items={data.toGrade} />}
        <Announcements items={data.announcements} />
        {data.isStudent && <Grades grades={data.grades} />}
        <People data={data} />
      </div>
      {data.isStudent && <Sidebar data={data} />}
    </div>
  );
}
