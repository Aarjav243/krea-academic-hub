"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconCommentLine, IconPrinterLine, IconRubricLine } from "@instructure/ui";
import { Button, Checkbox, Heading, ScreenReaderContent, SimpleSelect, TextInput, Tray } from "./ui";
import { Badge, type Tone } from "./Badge";
import { courseTotal, droppedIndexes } from "@/lib/gradebook";
import { fmtDateTime } from "@/lib/format";
import type { loadCourseGrades } from "@/data/gradebook";

type Data = Extract<Awaited<ReturnType<typeof loadCourseGrades>>, { staff: false }>;
type Row = Data["rows"][number];

const STATUS: Record<string, [string, Tone]> = { locked: ["Not open yet", "grey"], due: ["Not submitted", "grey"], missing: ["Missing", "red"], submitted: ["Submitted", "blue"], graded: ["Graded", "green"], excused: ["Excused", "grey"] };
const ARRANGE: [string, string][] = [["due", "Due Date"], ["title", "Title"], ["module", "Module"], ["group", "Assignment Group"]];
const quiet = "k-focus rounded text-xs font-semibold text-brand hover:underline";

// A box plot on a 0..points line: whiskers from min to max, a box from Q1 to Q3, the median, and the student's own score as a dot.
function BoxPlot({ row }: { row: Row }) {
  const s = row.summary!;
  const x = (v: number) => 12 + (Math.min(v, row.points) / row.points) * 316;
  const ink = { stroke: "var(--muted)" }, brand = { stroke: "var(--brand)" };
  const stats: [string, number, string][] = [["Low", s.min, "text-ink"], ["Q1", s.q1, "text-ink"], ["Q2 (Median)", s.median, "text-brand"], ["Q3", s.q3, "text-ink"], ["High", s.max, "text-ink"], ["You", row.score!, "text-green-700"]];
  // labels above the box: Q1 ends at the box's left edge, Q3 starts at its right edge, Q2 sits on the median when there is room
  const q2fits = Math.min(x(s.median) - x(s.q1), x(s.q3) - x(s.median)) >= 8;
  const qLabels: [string, number, "end" | "middle" | "start"][] = [["Q1", x(s.q1) - 1, "end"], ...(q2fits ? [["Q2", x(s.median), "middle"] as [string, number, "middle"]] : []), ["Q3", x(s.q3) + 1, "start"]];
  return (
    <div className="flex flex-wrap items-center gap-x-10 gap-y-4 rounded-xl bg-card p-4 ring-1 ring-line">
      <svg width={340} height={70} viewBox="0 0 340 70" role="img" aria-label={`Class scores: lowest ${s.min}, lower quartile (Q1) ${s.q1}, median (Q2) ${s.median}, upper quartile (Q3) ${s.q3}, highest ${s.max}. Your score ${row.score}.`}>
        {qLabels.map(([k, at, anchor]) => (
          <text key={k} x={at} y={16} textAnchor={anchor} fontSize={10} fontWeight={700} style={{ fill: k === "Q2" ? "var(--brand)" : "var(--muted)" }}>{k}</text>
        ))}
        <line x1={12} x2={328} y1={58} y2={58} strokeWidth={1} style={{ stroke: "var(--line)" }} />
        {/* whiskers, min to Q1 and Q3 to max, with end caps */}
        <line x1={x(s.min)} x2={x(s.q1)} y1={34} y2={34} strokeWidth={1.5} style={ink} />
        <line x1={x(s.q3)} x2={x(s.max)} y1={34} y2={34} strokeWidth={1.5} style={ink} />
        <line x1={x(s.min)} x2={x(s.min)} y1={28} y2={40} strokeWidth={1.5} style={ink} />
        <line x1={x(s.max)} x2={x(s.max)} y1={28} y2={40} strokeWidth={1.5} style={ink} />
        {/* box, Q1 to Q3, with the median (Q2) */}
        <rect x={x(s.q1)} y={22} width={Math.max(2, x(s.q3) - x(s.q1))} height={24} rx={3} strokeWidth={1.5} style={{ fill: "var(--brand-soft)", ...brand }} />
        <line x1={x(s.median)} x2={x(s.median)} y1={22} y2={46} strokeWidth={2.5} style={brand} />
        <circle cx={x(row.score!)} cy={34} r={5.5} fill="#0B874B" stroke="#fff" strokeWidth={2} />
        <text x={12} y={69} textAnchor="start" fontSize={10} style={{ fill: "var(--muted)" }}>0</text>
        <text x={328} y={69} textAnchor="end" fontSize={10} style={{ fill: "var(--muted)" }}>{row.points}</text>
      </svg>
      <dl className="flex flex-wrap gap-x-6 gap-y-2">
        {stats.map(([k, v, c]) => (
          <div key={k} className={k === "You" ? "border-l border-line pl-6" : ""}>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{k}</dt>
            <dd className={`text-lg font-bold ${c}`}>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// The student's Grades page (tasks.md 3.9). Everything on screen comes from the student's own rows; What-If scores never leave the browser.
export default function MyGradesView({ data }: { data: Data }) {
  const router = useRouter();
  const [arrange, setArrange] = useState("due");
  const [onlyGraded, setOnlyGraded] = useState(true);
  const [whatIf, setWhatIf] = useState<Record<number, string>>({});
  const [editing, setEditing] = useState<number | null>(null);
  const [details, setDetails] = useState<number | null>(null);
  const [tray, setTray] = useState<Row | null>(null);

  // A What-If score stands in for the real one, in the total only.
  const scoreOf = (r: Row) => {
    const w = whatIf[r.id];
    return w !== undefined && w.trim() !== "" && Number.isFinite(Number(w)) ? Number(w) : r.score;
  };
  const items = data.rows.map((r) => ({ points: r.points, groupId: r.groupId, score: scoreOf(r), excused: r.excused }));
  const total = courseTotal(items, data.groups, data.weighted, onlyGraded).pct;
  const dropped = new Set([...droppedIndexes(items, data.groups, onlyGraded)].map((i) => data.rows[i].id)); // scores the total leaves out
  const changed = Object.values(whatIf).some((v) => v.trim() !== "");

  const sorted = [...data.rows].sort((a, b) => (arrange === "title" ? a.title.localeCompare(b.title) : (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity)));
  const buckets: [string, Row[]][] =
    arrange === "module" || arrange === "group"
      ? sorted.reduce((all, r) => {
          const name = (arrange === "module" ? r.module : r.group) || "None";
          const hit = all.find(([n]) => n === name);
          if (hit) hit[1].push(r); else all.push([name, [r]]);
          return all;
        }, [] as [string, Row[]][])
      : [["", sorted]];

  const scoreCell = (r: Row) => {
    const shown = scoreOf(r);
    const fake = whatIf[r.id]?.trim() ? true : false;
    if (editing === r.id)
      return (
        <div className="flex justify-end">
          <TextInput
            autoFocus size="small" width="6rem" renderLabel={<ScreenReaderContent>What-If score for {r.title}</ScreenReaderContent>}
            value={whatIf[r.id] ?? ""} onChange={(_e, v) => setWhatIf({ ...whatIf, [r.id]: v })}
            onBlur={() => setEditing(null)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") setEditing(null); }}
          />
        </div>
      );
    return (
      <div className="text-right">
        <p className="whitespace-nowrap text-ink">
          {fake && <span className="mr-2"><Badge tone="amber">What-If</Badge></span>}
          {dropped.has(r.id) && <span className="mr-2"><Badge>Dropped</Badge></span>}
          {r.excused ? <span className="text-muted">Excused</span> : shown == null ? <span className="text-muted">–</span> : <strong className="text-base">{shown}</strong>}
          <span className="text-muted"> / {r.points}</span>
        </p>
        <div className="no-print mt-1 flex justify-end gap-3">
          <button type="button" className={quiet} onClick={() => setEditing(r.id)} aria-label={`What-If score for ${r.title}`}>What-If</button>
          {r.summary && <button type="button" className={quiet} onClick={() => setDetails(details === r.id ? null : r.id)} aria-label={`Score details for ${r.title}`} aria-expanded={details === r.id}>Score Details</button>}
        </div>
      </div>
    );
  };

  const th = "px-5 py-3 font-semibold";
  const table = (rows: Row[], caption: string) => (
    <div className="k-card overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-line bg-soft text-left text-xs uppercase tracking-wide text-muted">
          <tr>
            <th scope="col" className={th}>Name</th>
            <th scope="col" className={th}>Due</th>
            <th scope="col" className={th}>Submitted</th>
            <th scope="col" className={th}>Status</th>
            <th scope="col" className={`${th} text-right`}>Score</th>
            <th scope="col" className={th}><span className="sr-only">Comments and rubric</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => {
            const dim = r.old ? "opacity-55" : "";
            const [status, tone] = STATUS[r.state] ?? [r.state, "grey"];
            return (
              <Fragment key={r.id}>
                <tr className="align-top hover:bg-soft/60">
                  <th scope="row" className={`px-5 py-4 text-left font-normal ${dim}`}>
                    <Link href={`/courses/${data.sectionId}/assignments/${r.id}`} className="font-semibold text-brand hover:underline">{r.title}</Link>
                    {r.group && <span className="mt-0.5 block text-xs text-muted">{r.group}</span>}
                  </th>
                  <td className={`whitespace-nowrap px-5 py-4 text-muted ${dim}`}>{r.dueAt ? fmtDateTime(r.dueAt) : "–"}</td>
                  <td className={`whitespace-nowrap px-5 py-4 text-muted ${dim}`}>{r.submittedAt ? fmtDateTime(r.submittedAt) : "–"}</td>
                  <td className={`px-5 py-4 ${dim}`}>
                    <span className="flex flex-wrap gap-1.5"><Badge tone={tone}>{status}</Badge>{r.late && r.state !== "excused" && <Badge tone="amber">Late</Badge>}</span>
                  </td>
                  <td className="px-5 py-4">{scoreCell(r)}</td>
                  <td className="px-5 py-4">
                    <span className="flex items-center justify-end gap-2 text-muted">
                      {r.commentCount > 0 && (
                        <button type="button" onClick={() => setTray(r)} aria-label={`${r.commentCount} comment${r.commentCount === 1 ? "" : "s"} on ${r.title}`}
                          className="k-focus inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-semibold text-brand hover:bg-brand-soft">
                          <span aria-hidden><IconCommentLine /></span>{r.commentCount}
                        </button>
                      )}
                      {r.rubric && <span role="img" title="This assignment has a rubric" aria-label="Has a rubric"><IconRubricLine /></span>}
                    </span>
                  </td>
                </tr>
                {details === r.id && r.summary && (
                  <tr><td colSpan={6} className="bg-soft px-5 py-4"><BoxPlot row={r} /></td></tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-ink">Grades</h1>
        <button type="button" className="k-btn no-print" onClick={() => window.print()}><span aria-hidden><IconPrinterLine /></span>Print Grades</button>
      </div>

      <section aria-label="Summary" className="k-card grid gap-6 p-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="grid content-start gap-3">
          <p className="text-sm font-semibold text-muted">Total: <strong className="block text-4xl font-bold text-ink">{total == null ? "–" : `${total}%`}</strong>{changed && " (What-If)"}</p>
          {total != null && (
            <div aria-hidden className="h-2 overflow-hidden rounded-full bg-soft ring-1 ring-inset ring-line">
              <div className={`h-full rounded-full ${changed ? "bg-amber-500" : "bg-brand"}`} style={{ width: `${Math.min(100, Math.max(0, total))}%` }} />
            </div>
          )}
          {changed && <button type="button" className="k-btn no-print justify-self-start" onClick={() => setWhatIf({})}>Revert to actual scores</button>}
        </div>
        <div className="no-print grid content-start gap-4 lg:border-l lg:border-line lg:pl-6">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
            <SimpleSelect renderLabel="Course" value={String(data.sectionId)} onChange={(_e, d) => router.push(`/courses/${d.value}/grades`)}>
              {data.courses.map((c) => <SimpleSelect.Option key={c.sectionId} id={`c-${c.sectionId}`} value={String(c.sectionId)}>{c.label}</SimpleSelect.Option>)}
            </SimpleSelect>
            <SimpleSelect renderLabel="Arrange By" value={arrange} onChange={(_e, d) => setArrange(String(d.value))}>
              {ARRANGE.map(([v, label]) => <SimpleSelect.Option key={v} id={`a-${v}`} value={v}>{label}</SimpleSelect.Option>)}
            </SimpleSelect>
          </div>
          <Checkbox label="Calculate based only on graded assignments" checked={onlyGraded} onChange={(e) => setOnlyGraded(e.target.checked)} />
        </div>
      </section>

      {data.rows.length === 0 ? <p className="k-card p-6 text-center text-sm text-muted">There are no published assignments yet.</p> : buckets.map(([name, rows]) => (
        <div key={name}>
          {name && <h3 className="mb-2 text-base font-bold text-ink">{name}</h3>}
          {table(rows, name || "Grades")}
        </div>
      ))}

      <Tray label="Feedback" open={!!tray} onDismiss={() => setTray(null)} placement="end" size="small" shouldCloseOnDocumentClick>
        <div className="grid gap-4 p-5">
          <div><Button size="small" onClick={() => setTray(null)}>Close</Button></div>
          <Heading level="h2">Feedback: {tray?.title}</Heading>
          {tray?.feedback.map((m) => (
            <div key={m.id} className="rounded-xl border border-line bg-soft p-3">
              <p className="text-sm"><strong className="text-ink">{m.author}</strong> <span className="text-xs text-muted">{fmtDateTime(m.at)}</span></p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{m.body}</p>
            </div>
          ))}
        </div>
      </Tray>
    </div>
  );
}
