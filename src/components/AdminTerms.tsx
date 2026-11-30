"use client";

import { useState } from "react";
import { ActionForm, btn, btnLight, card, field, useRun } from "./AdminForm";
import { createDisciplineAction, createTermAction, editDisciplineAction, editTermAction } from "@/actions/admin";
import type { loadTerms } from "@/data/admin";

type Data = Awaited<ReturnType<typeof loadTerms>>;

// One table row with an Edit button. Edit swaps the row for a small form; Save runs the action, Cancel puts the row back.
function EditableRow({ label, cells, save, done, children }: { label: string; cells: React.ReactNode; save: (f: FormData) => Promise<{ error?: string }>; done: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { run, busy, error } = useRun();
  if (!open) return <tr className="border-b border-line">{cells}<td><button type="button" className={btnLight} aria-label={`Edit ${label}`} onClick={() => setOpen(true)}>Edit</button></td></tr>;
  return (
    <tr className="border-b border-line">
      <td colSpan={5} className="py-2">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => save(new FormData(e.currentTarget)), done)) setOpen(false);
          }}
        >
          {children}
          <button type="submit" className={btn} disabled={busy}>Save</button>
          <button type="button" className={btnLight} onClick={() => setOpen(false)}>Cancel</button>
          {error && <p role="alert" className="w-full text-sm text-red-700">{error}</p>}
        </form>
      </td>
    </tr>
  );
}

// Terms: the admin makes new ones and edits the old.
export default function AdminTerms({ data }: { data: Data }) {
  return (
    <div className="grid max-w-4xl gap-6">
      <section aria-label="Terms" className={card}>
        <h2 className="mb-2 text-lg font-semibold">Terms</h2>
        <table className="mb-4 w-full text-left text-sm">
          <thead><tr className="border-b border-line"><th className="py-1.5">Name</th><th>Dates</th><th>Sections</th><th>Registration window</th><th></th></tr></thead>
          <tbody>
            {data.terms.map((t) => (
              <EditableRow
                key={t.id} label={`term ${t.name}`} save={editTermAction.bind(null, t.id)} done="Term saved."
                cells={<><td className="py-1.5">{t.name}</td><td>{t.dates}</td><td>{t.sections}</td><td>{t.window}</td></>}
              >
                <input className={field} name="name" defaultValue={t.name} aria-label="Rename term" required />
                <label className="grid gap-1 text-sm">New start date<input className={field} name="start" type="date" defaultValue={t.start} required /></label>
                <label className="grid gap-1 text-sm">New end date<input className={field} name="end" type="date" defaultValue={t.end} required /></label>
              </EditableRow>
            ))}
          </tbody>
        </table>
        <ActionForm action={createTermAction} done="Term created." submit="Create term">
          <div className="flex flex-wrap items-end gap-3">
            <input className={field} name="name" placeholder="Name, like 2026-27 T3" aria-label="Term name" required />
            <label className="grid gap-1 text-sm">Starts<input className={field} name="start" type="date" required /></label>
            <label className="grid gap-1 text-sm">Ends<input className={field} name="end" type="date" required /></label>
          </div>
        </ActionForm>
      </section>
    </div>
  );
}

// Disciplines: a new one gets a Major and a Minor program; renaming one renames them too.
export function AdminDisciplines({ data }: { data: Data }) {
  return (
    <div className="grid max-w-4xl gap-6">
      <section aria-label="Disciplines" className={card}>
        <h2 className="mb-2 text-lg font-semibold">Disciplines</h2>
        <table className="mb-4 w-full text-left text-sm">
          <thead><tr className="border-b border-line"><th className="py-1.5">Code</th><th>Name</th><th>HOD</th><th>Courses</th><th></th></tr></thead>
          <tbody>
            {data.disciplines.map((d) => (
              <EditableRow
                key={d.id} label={`discipline ${d.name}`} save={editDisciplineAction.bind(null, d.id)} done="Discipline saved."
                cells={<><td className="py-1.5">{d.code}</td><td>{d.name}</td><td>{d.hod}</td><td>{d.courses}</td></>}
              >
                <span className="text-sm text-muted">{d.code} (code stays)</span>
                <input className={field} name="name" defaultValue={d.name} aria-label="Rename discipline" required />
              </EditableRow>
            ))}
          </tbody>
        </table>
        <ActionForm action={createDisciplineAction} done="Discipline created." submit="Create discipline">
          <div className="flex flex-wrap gap-3">
            <input className={field} name="code" placeholder="Code, like LING" aria-label="Discipline code" required />
            <input className={field} name="name" placeholder="Name, like Linguistics" aria-label="Discipline name" required />
          </div>
        </ActionForm>
      </section>
    </div>
  );
}
