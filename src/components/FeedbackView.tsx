"use client";

import { useState } from "react";
import Link from "next/link";
import { Badge } from "./Badge";
import FeedbackForm from "./FeedbackForm";
import { MIN_RESPONSES } from "@/lib/feedback";
import type { loadFeedback } from "@/data/feedback";

type Data = Awaited<ReturnType<typeof loadFeedback>>;
const field = "rounded-md border border-line bg-card px-2 py-1.5 text-sm";

// Students: the feedback forms of their courses. Professors, HODs and admins: results per course (averages, how many gave each score, shuffled comments).
export default function FeedbackView({ data }: { data: Data }) {
  const [q, setQ] = useState("");
  const { student, staff } = data;
  const shown = staff?.rows.filter((r) => !q || `${r.label} ${r.title}`.toLowerCase().includes(q.toLowerCase())) ?? [];

  return (
    <div className="grid max-w-4xl gap-6">
      <h1 className="text-2xl font-semibold">Course feedback</h1>

      {student && (
        <section aria-label="My feedback forms" className="grid gap-4">
          <h2 className="text-lg font-semibold">My courses</h2>
          {student.length === 0 && <p className="text-sm text-muted">No feedback form is open for your courses.</p>}
          {student.map((f) => (
            <div key={f.sectionId} className="rounded-lg border border-line bg-card p-4">
              <div className="mb-2 flex flex-wrap items-center gap-3">
                <h3 className="mr-auto font-semibold">{f.label} · {f.title}</h3>
                {f.state === "sent" && <Badge tone="green">Sent</Badge>}
                {f.state === "soon" && <Badge tone="grey">Opens {f.opens}</Badge>}
                {f.state === "open" && <Badge tone="amber">Not sent yet</Badge>}
              </div>
              {f.state === "open" && <FeedbackForm sectionId={f.sectionId} label={f.label} />}
              {f.state === "sent" && <p className="text-sm text-muted">Thank you. Your feedback was sent.</p>}
            </div>
          ))}
        </section>
      )}

      {staff && (
        <section aria-label="Feedback results" className="grid gap-4">
          <h2 className="text-lg font-semibold">Results</h2>
          <p className="text-sm text-muted">Answers are anonymous. Averages and comments show only from {MIN_RESPONSES} responses. A professor sees results after final grades are submitted.</p>
          {staff.detail && (
            <div className="rounded-lg border border-line bg-card p-4">
              <p className="mb-2 text-sm"><Link href="/feedback" className="text-brand underline">All courses</Link></p>
              <h3 className="mb-2 text-lg font-semibold">{staff.detail.label} · {staff.detail.title} <span className="text-sm font-normal text-muted">({staff.detail.term})</span></h3>
              {!staff.detail.summary ? (
                <p role="status" className="text-sm">{staff.detail.count} {staff.detail.count === 1 ? "response" : "responses"}. Results show from {MIN_RESPONSES} responses, so nobody can be picked out.</p>
              ) : (
                <>
                  <p className="mb-3 text-sm text-muted">{staff.detail.summary.count} responses</p>
                  <ul className="mb-4 grid gap-3">
                    {staff.detail.summary.averages.map((a) => (
                      <li key={a.key}>
                        <p className="flex justify-between text-sm"><span>{a.label}</span><span className="font-semibold">{a.average.toFixed(1)} / 5</span></p>
                        <div className="mt-1 flex h-3 overflow-hidden rounded bg-soft" role="img" aria-label={`Scores 1 to 5: ${a.counts.join(", ")}`}>
                          {a.counts.map((c, i) => <span key={i} style={{ width: `${(c / staff.detail!.summary!.count) * 100}%` }} className={["bg-red-400", "bg-amber-400", "bg-yellow-300", "bg-green-400", "bg-green-600"][i]} title={`${i + 1}: ${c}`} />)}
                        </div>
                      </li>
                    ))}
                  </ul>
                  <h4 className="mb-1 font-semibold">Comments (in random order)</h4>
                  {staff.detail.summary.comments.length === 0 && <p className="text-sm text-muted">No comments.</p>}
                  <ul className="grid gap-2 text-sm">{staff.detail.summary.comments.map((c, i) => <li key={i} className="rounded-md bg-soft p-2">{c}</li>)}</ul>
                </>
              )}
            </div>
          )}
          <input className={field} placeholder="Search code or title" aria-label="Search courses" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="overflow-x-auto rounded-lg border border-line bg-card">
            <table className="w-full text-left text-sm">
              <thead className="bg-soft text-xs uppercase text-muted"><tr><th className="p-2">Course</th><th className="p-2">Term</th><th className="p-2">Responses</th><th className="p-2"><span className="sr-only">Open</span></th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.sectionId} className="border-t border-line">
                    <td className="p-2"><span className="font-semibold">{r.label}</span> {r.title}</td>
                    <td className="p-2">{r.term}</td>
                    <td className="p-2">{r.ok ? r.count : <Badge tone="grey">After final grades</Badge>}</td>
                    <td className="p-2">{r.ok && <Link href={`/feedback?section=${r.sectionId}`} className="text-brand underline" aria-label={`Results for ${r.label}`}>Results</Link>}</td>
                  </tr>
                ))}
                {shown.length === 0 && <tr><td colSpan={4} className="p-4 text-muted">No courses.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {!student && !staff && <p className="text-sm text-muted">There is no feedback for you here.</p>}
    </div>
  );
}
