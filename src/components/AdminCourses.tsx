"use client";

import { useState } from "react";
import Link from "next/link";
import { ActionForm, card, field } from "./AdminForm";
import { createCourseAction } from "@/actions/admin";
import type { loadCourses } from "@/data/admin";

type Data = Awaited<ReturnType<typeof loadCourses>>;

// Courses: search, and create one with its R/E tags, prerequisites and first sections. HOD: own discipline only.
export default function AdminCourses({ data }: { data: Data }) {
  const [disc, setDisc] = useState(data.canCreateCore ? "" : String(data.disciplines[0]?.id ?? ""));
  const programs = data.disciplines.find((d) => String(d.id) === disc)?.programs ?? [];
  const link = (page: number) => `/admin/courses?${new URLSearchParams({ ...(data.filters.q && { q: data.filters.q }), ...(data.filters.discipline && { discipline: data.filters.discipline }), page: String(page) })}`;
  return (
    <div className="grid max-w-5xl gap-6">
      <section aria-label="Find courses" className={card}>
        <form method="get" className="mb-3 flex flex-wrap gap-3">
          <input className={field} name="q" defaultValue={data.filters.q} placeholder="Code or title" aria-label="Search courses" />
          <select className={field} name="discipline" defaultValue={data.filters.discipline} aria-label="Discipline">
            <option value="">All disciplines</option>{data.disciplines.map((d) => <option key={d.id} value={d.code}>{d.name}</option>)}
          </select>
          <button type="submit" className="rounded-md border border-line bg-card px-3 py-1.5 text-sm font-semibold">Search</button>
        </form>
        <p className="mb-2 text-sm text-muted">{data.total} course{data.total === 1 ? "" : "s"}</p>
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-line"><th className="py-1.5">Code</th><th>Title</th><th>Credits</th><th>Discipline</th><th>Tags</th><th>Prerequisites</th><th>Sections</th></tr></thead>
          <tbody>
            {data.rows.map((c) => (
              <tr key={c.id} className="border-b border-line align-top">
                <td className="py-1.5 font-semibold">{c.code}{c.crossCode && <span className="font-normal text-muted"> / {c.crossCode}</span>}</td>
                <td>{c.title}</td><td>{c.credits}</td><td>{c.discipline}</td><td>{c.tags}</td><td>{c.prereqs}</td><td>{c.sections}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.rows.length === 0 && <p className="mt-2 text-sm text-muted">No course matches.</p>}
        <nav aria-label="Pages" className="mt-3 flex items-center gap-4 text-sm">
          {data.page > 1 && <Link className="text-brand underline" href={link(data.page - 1)}>Previous</Link>}
          <span>Page {data.page} of {data.pages}</span>
          {data.page < data.pages && <Link className="text-brand underline" href={link(data.page + 1)}>Next</Link>}
        </nav>
      </section>

      <section aria-label="Create a course" className={card}>
        <h2 className="mb-2 text-lg font-semibold">Create a course</h2>
        <ActionForm action={createCourseAction} done="Course created." submit="Create course">
          <div className="flex flex-wrap gap-3">
            <input className={field} name="code" placeholder="Code, like DATA310" aria-label="Course code" required />
            <input className={field} name="title" placeholder="Title" aria-label="Course title" required />
            <input className={field} name="credits" type="number" min={1} max={8} defaultValue={4} aria-label="Credits" required />
            <input className={field} name="seats" type="number" min={1} max={300} defaultValue={40} aria-label="Seat limit per section" required />
          </div>
          <div className="flex flex-wrap gap-3">
            <select className={field} name="discipline" aria-label="Course discipline" value={disc} onChange={(e) => setDisc(e.target.value)}>
              {data.canCreateCore && <option value="">Core (KCCS)</option>}
              {data.disciplines.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <input className={field} name="crossCode" placeholder="Cross-listed code (optional)" aria-label="Cross-listed code" />
            <input className={field} name="prereqs" placeholder="Prerequisite codes, like DATA101, STAT110" aria-label="Prerequisite codes" />
          </div>
          {programs.length > 0 && (
            <fieldset className="grid gap-1 text-sm">
              <legend className="mb-1 text-muted">Counts as (R = required, E = elective)</legend>
              {programs.map((p) => (
                <label key={p.id} className="flex items-center gap-2">
                  <input type="checkbox" name="programs" value={p.id} />{p.label}
                  <select className={field} name={`tag-${p.id}`} aria-label={`Tag for ${p.label}`} defaultValue="R"><option value="R">R</option><option value="E">E</option></select>
                </label>
              ))}
            </fieldset>
          )}
          <fieldset className="flex flex-wrap items-center gap-3 text-sm">
            <legend className="mb-1 text-muted">First sections (0 = none yet)</legend>
            <input className={field} name="sections" type="number" min={0} max={6} defaultValue={1} aria-label="Number of sections" />
            <select className={field} name="term" aria-label="Term for the sections">{data.terms.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            <input className={field} name="batch" type="number" placeholder="Batch year" aria-label="Batch year of the sections" />
            <input className={field} name="trimester" type="number" min={1} max={12} placeholder="Trimester no." aria-label="Trimester number" />
          </fieldset>
        </ActionForm>
      </section>
    </div>
  );
}
