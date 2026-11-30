"use client";

import Link from "next/link";
import { btn, btnLight, card, field, useRun } from "./AdminForm";
import { saveFeedbackFormAction } from "@/actions/feedback";
import type { loadFeedbackAdmin } from "@/data/feedback";

type Data = Awaited<ReturnType<typeof loadFeedbackAdmin>>;
type Row = Data["rows"][number];

// One section: with a form, change when it opens; without, make one.
function FormRow({ r }: { r: Row }) {
  const { run, busy, error } = useRun();
  const exists = r.form !== null;
  return (
    <tr className="border-b border-line align-top">
      <td className="py-1.5">{r.label}</td>
      <td>{r.title}</td>
      <td>{exists ? `Opens: ${r.form!.shown}` : "No form"}</td>
      <td>{exists ? r.form!.responses : ""}</td>
      <td>
        <form className="flex flex-wrap items-center gap-2" onSubmit={async (e) => { e.preventDefault(); await run(() => saveFeedbackFormAction(r.sectionId, exists, new FormData(e.currentTarget)), exists ? "Opening date saved." : "Form created."); }}>
          <input className={field} type="date" name="opens" defaultValue={r.form?.opens ?? ""} aria-label={`Opening date for ${r.label}`} />
          <button type="submit" className={exists ? btnLight : btn} disabled={busy} aria-label={`${exists ? "Save date" : "Create form"} for ${r.label}`}>{exists ? "Save date" : "Create form"}</button>
          {exists && <Link className="text-brand underline" href={`/feedback?section=${r.sectionId}`}>Results</Link>}
        </form>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </td>
    </tr>
  );
}

// Admin: a form for every section of this term, and when it opens. Blank date = open at once.
export default function AdminFeedback({ data }: { data: Data }) {
  const link = (page: number) => `/admin/feedback?${new URLSearchParams({ ...(data.q && { q: data.q }), page: String(page) })}`;
  return (
    <div className="grid max-w-5xl gap-6">
      <section aria-label="Feedback forms" className={card}>
        <form method="get" className="mb-3 flex flex-wrap gap-3">
          <input className={field} name="q" defaultValue={data.q} placeholder="Course code or title" aria-label="Search courses" />
          <button type="submit" className={btnLight}>Search</button>
        </form>
        <p className="mb-2 text-sm text-muted">{data.total} {data.total === 1 ? "section" : "sections"} this term. A blank date opens the form at once. Answers stay anonymous; a date change does not touch them.</p>
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-line"><th className="py-1.5">Section</th><th>Course</th><th>Form</th><th>Answers</th><th>Opening date</th></tr></thead>
          <tbody>{data.rows.map((r) => <FormRow key={r.sectionId} r={r} />)}</tbody>
        </table>
        {data.rows.length === 0 && <p className="mt-2 text-sm text-muted">No section matches.</p>}
        <nav aria-label="Pages" className="mt-3 flex items-center gap-4 text-sm">
          {data.page > 1 && <Link className="text-brand underline" href={link(data.page - 1)}>Previous</Link>}
          <span>Page {data.page} of {data.pages}</span>
          {data.page < data.pages && <Link className="text-brand underline" href={link(data.page + 1)}>Next</Link>}
        </nav>
      </section>
    </div>
  );
}
