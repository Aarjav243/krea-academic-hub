"use client";

import { useState } from "react";
import Link from "next/link";
import { ActionForm, btnLight, card, field, useRun } from "./AdminForm";
import { dropEnrolAction, enrolAction, removeUserAction } from "@/actions/admin";
import type { loadUser } from "@/data/admin";

type Data = Awaited<ReturnType<typeof loadUser>>;

// One person: the courses they hold now, adding them to a section, and switching the login off or on. Every change needs a reason and is logged.
export default function AdminUserDetail({ data }: { data: Data }) {
  const { person: p } = data;
  const [reason, setReason] = useState("");
  const { run, busy, error } = useRun();
  return (
    <div className="grid max-w-3xl gap-6">
      <p><Link className="text-sm text-brand underline" href="/admin/users">← All people</Link></p>
      <section aria-label="Person" className={card}>
        <h2 className="text-xl font-semibold">{p.name}{!p.active && <span className="ml-2 rounded bg-red-50 px-1.5 text-sm text-red-700">Removed</span>}</h2>
        <p className="text-sm text-muted">{p.email}{p.rollNo && ` · ${p.rollNo}`}{p.roles.length > 0 && ` · ${p.roles.join(", ")}`}</p>
      </section>

      <section aria-label="Courses" className={card}>
        <h2 className="mb-2 text-lg font-semibold">Courses now and next</h2>
        {data.held.length === 0 && <p className="text-sm text-muted">None.</p>}
        <ul className="grid gap-1 text-sm">
          {data.held.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-2">
              <span>{e.name} · {e.role} · {e.term}</span>
              {e.canChange && <button type="button" className={btnLight} disabled={busy} onClick={() => run(() => dropEnrolAction(e.id, reason), "Dropped and logged.")}>Drop</button>}
            </li>
          ))}
        </ul>
        {data.past > 0 && <p className="mt-2 text-sm text-muted">{data.past} earlier enrolment{data.past > 1 ? "s" : ""} kept in the records.</p>}
        <label className="mt-3 grid gap-1 text-sm">Reason (needed to drop{data.canRemove ? " or remove" : ""})
          <input className={field} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" />
        </label>
        {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      </section>

      {p.active && (
        <section aria-label="Add to a section" className={card}>
          <h2 className="mb-2 text-lg font-semibold">Add to a section</h2>
          <ActionForm action={enrolAction} done="Added and logged." submit="Add to section">
            <input type="hidden" name="userId" value={p.id} />
            <div className="flex flex-wrap gap-3">
              <input className={field} name="section" list="open-sections" placeholder="Section code" aria-label="Section code" required />
              <datalist id="open-sections">{data.sections.map((s) => <option key={s} value={s} />)}</datalist>
              <select className={field} name="role" aria-label="Role in the section" defaultValue={p.isStudent ? "STUDENT" : "TA"}>
                {p.isStudent && <option value="STUDENT">Student</option>}<option value="TA">TA</option><option value="TEACHER">Professor</option>
              </select>
            </div>
            <input className={field} name="reason" placeholder="Reason (required)" aria-label="Reason for adding" required />
          </ActionForm>
        </section>
      )}

      {data.canRemove && (
        <section aria-label="Remove or restore" className={card}>
          <h2 className="mb-2 text-lg font-semibold">{p.active ? "Remove this person" : "Restore this person"}</h2>
          <p className="mb-2 text-sm text-muted">
            {p.active ? "They can no longer sign in and their courses are dropped. Their grades and attendance stay in the records." : "They can sign in again. Dropped courses stay dropped."}
          </p>
          <button type="button" className={btnLight} disabled={busy} onClick={() => run(() => removeUserAction(p.id, reason, !p.active), p.active ? "Person removed." : "Person restored.")}>
            {p.active ? "Remove person" : "Restore person"}
          </button>
        </section>
      )}
    </div>
  );
}
