"use client";

import { useState } from "react";
import Link from "next/link";
import { ActionForm, card, field } from "./AdminForm";
import { addUserAction } from "@/actions/admin";
import type { loadUsers } from "@/data/admin";

type Data = Awaited<ReturnType<typeof loadUsers>>;
const ROLES = [["", "Everyone"], ["student", "Students"], ["professor", "Professors"], ["ta", "TAs"], ["hod", "HODs"], ["admin", "Admins"], ["removed", "Removed"]];

// People: search, filter, open one, and (admin) add a student, professor or TA.
export default function AdminUsers({ data }: { data: Data }) {
  const [role, setRole] = useState("STUDENT");
  const link = (page: number) => `/admin/users?${new URLSearchParams({ ...(data.filters.q && { q: data.filters.q }), ...(data.filters.role && { role: data.filters.role }), page: String(page) })}`;
  return (
    <div className="grid max-w-5xl gap-6">
      <section aria-label="Find people" className={card}>
        <form method="get" className="mb-3 flex flex-wrap gap-3">
          <input className={field} name="q" defaultValue={data.filters.q} placeholder="Name, email or roll number" aria-label="Search people" />
          <select className={field} name="role" defaultValue={data.filters.role} aria-label="Role">{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <button type="submit" className="rounded-md border border-line bg-card px-3 py-1.5 text-sm font-semibold">Search</button>
        </form>
        <p className="mb-2 text-sm text-muted">{data.total} {data.total === 1 ? "person" : "people"}</p>
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-line"><th className="py-1.5">Name</th><th>Email</th><th>Roll number</th><th>Role</th></tr></thead>
          <tbody>
            {data.rows.map((u) => (
              <tr key={u.id} className="border-b border-line">
                <td className="py-1.5"><Link className="text-brand underline" href={`/admin/users/${u.id}`}>{u.name}</Link>{!u.active && <span className="ml-2 rounded bg-red-50 px-1.5 text-xs text-red-700">Removed</span>}</td>
                <td>{u.email}</td><td>{u.rollNo}</td><td>{u.roles.join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.rows.length === 0 && <p className="mt-2 text-sm text-muted">Nobody matches.</p>}
        <nav aria-label="Pages" className="mt-3 flex items-center gap-4 text-sm">
          {data.page > 1 && <Link className="text-brand underline" href={link(data.page - 1)}>Previous</Link>}
          <span>Page {data.page} of {data.pages}</span>
          {data.page < data.pages && <Link className="text-brand underline" href={link(data.page + 1)}>Next</Link>}
        </nav>
      </section>

      {data.canAdd && (
        <section aria-label="Add a person" className={card}>
          <h2 className="mb-2 text-lg font-semibold">Add a person</h2>
          <ActionForm action={addUserAction} done="Person added." submit="Add person">
            <div className="flex flex-wrap gap-3">
              <input className={field} name="name" placeholder="Full name" aria-label="Full name" required />
              <input className={field} name="email" placeholder="Email (blank = made from the name)" aria-label="Email" />
              <select className={field} name="role" aria-label="New role" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="STUDENT">Student</option><option value="TEACHER">Professor</option><option value="TA">TA</option>
              </select>
            </div>
            {role === "STUDENT" && (
              <>
                <div className="flex flex-wrap gap-3">
                  <input className={field} name="batch" type="number" min={2000} max={2100} placeholder="Batch year, like 2026" aria-label="Batch year" required />
                  <select className={field} name="degree" aria-label="Degree length" defaultValue="4"><option value="3">3 years</option><option value="4">4 years</option></select>
                </div>
                <fieldset className="text-sm">
                  <legend className="mb-1 text-muted">Programs (when a course fits two, the one higher in this list counts)</legend>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {data.programs.map((p) => <label key={p.id} className="flex items-center gap-1"><input type="checkbox" name="programs" value={p.id} />{p.label}</label>)}
                  </div>
                </fieldset>
              </>
            )}
            <p className="text-sm text-muted">The new person signs in with the shared demo password.</p>
          </ActionForm>
        </section>
      )}
    </div>
  );
}
