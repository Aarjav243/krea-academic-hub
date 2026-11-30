"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "./Badge";
import { useToast } from "./ui";
import { registerAction } from "@/actions/registration";
import type { loadRegistration } from "@/data/registration";

type Data = NonNullable<Awaited<ReturnType<typeof loadRegistration>>>;
type Row = Data["rows"][number];
type Slot = Row["slots"][number];

const clashes = (a: Slot, b: Slot) => a.day === b.day && a.start < b.end && b.start < a.end; // "HH:MM" compares as text
const slotText = (r: Row) => r.slots.map((s) => `${s.dayName} ${s.start}–${s.end}`).join(", ");
const field = "rounded-md border border-line bg-card px-2 py-1.5 text-sm";

// Next term's catalogue (filters, seats left, prerequisites) and "My registration" with a live credit count. Registering and dropping are instant; the server checks every rule.
export default function RegistrationView({ data }: { data: Data }) {
  const router = useRouter();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [disc, setDisc] = useState("");
  const [kind, setKind] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  const mine = data.rows.filter((r) => r.registered);
  const credits = mine.reduce((n, r) => n + r.credits, 0);
  // a class clashes with a registered one when they overlap on the same day (a warning only; registering is still allowed)
  const clashWith = (r: Row) => mine.find((m) => m.sectionId !== r.sectionId && m.slots.some((a) => r.slots.some((b) => clashes(a, b))))?.label;
  const shown = data.rows.filter((r) =>
    (!q || `${r.code} ${r.name}`.toLowerCase().includes(q.toLowerCase())) && (!disc || r.disciplineCode === disc) &&
    (!kind || (kind === "CORE" ? r.core : r.tag === kind)));

  const change = async (r: Row) => {
    setBusy(r.sectionId);
    const res = await registerAction(r.sectionId, r.registered);
    setBusy(null);
    if (res.error) return setError(res.error);
    setError("");
    toast(r.registered ? `Dropped ${r.label}.` : `Registered for ${r.label}.`);
    router.refresh();
  };

  return (
    <div>
      <h1 className="text-2xl font-semibold">Registration · {data.term}</h1>
      <p className="mb-4 text-sm text-muted">Registration window: {data.window}.</p>
      {!data.open && <p role="status" className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{data.why}</p>}
      {error && <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <section aria-label="My registration" className="mb-6 rounded-lg border border-line bg-card p-4">
        <div className="mb-2 flex flex-wrap items-center gap-3">
          <h2 className="mr-auto text-lg font-semibold">My registration</h2>
          <span className="text-sm font-semibold">{credits} of {data.normalLimit} credits</span>
          {credits > data.normalLimit && <Badge tone="amber">Overload</Badge>}
        </div>
        {credits > data.normalLimit && (
          <p className="mb-2 text-sm text-amber-800">
            More than {data.normalLimit} credits uses one of your 2 overload trimesters (the most is {data.overloadLimit} credits). You have used {data.overloadsElsewhere} before.
          </p>
        )}
        {mine.length === 0 && <p className="text-sm text-muted">You have not registered for any course yet.</p>}
        <ul className="grid gap-2">
          {mine.map((r) => (
            <li key={r.sectionId} className="flex flex-wrap items-center gap-3 text-sm">
              <span className="font-semibold">{r.label}</span>
              <span className="mr-auto">{r.name}</span>
              {clashWith(r) && <Badge tone="amber">Clashes with {clashWith(r)}</Badge>}
              <span>{r.credits} credits</span>
              <button type="button" className={field} disabled={!data.open || busy === r.sectionId} onClick={() => change(r)} aria-label={`Drop ${r.label}`}>Drop</button>
            </li>
          ))}
        </ul>
      </section>

      <div className="mb-3 flex flex-wrap gap-3">
        <input className={field} placeholder="Search code or title" aria-label="Search courses" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={field} aria-label="Discipline" value={disc} onChange={(e) => setDisc(e.target.value)}>
          <option value="">All disciplines</option>
          {data.disciplines.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}
        </select>
        <select className={field} aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">All types</option>
          <option value="R">Required (R) for my programs</option>
          <option value="E">Elective (E) for my programs</option>
          <option value="CORE">Core</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-lg border border-line bg-card">
        <table className="w-full text-left text-sm">
          <thead className="bg-soft text-xs uppercase text-muted">
            <tr><th className="p-2">Course</th><th className="p-2">Credits</th><th className="p-2">Faculty</th><th className="p-2">When</th><th className="p-2">Seats left</th><th className="p-2">Prerequisites</th><th className="p-2"><span className="sr-only">Action</span></th></tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.sectionId} className="border-t border-line align-top">
                <td className="p-2"><p className="font-semibold">{r.label}{r.tag && <span className="ml-1 text-xs text-muted">({r.tag})</span>}</p><p>{r.name.includes(" - ") ? r.name.slice(r.name.indexOf(" - ") + 3) : r.name}</p></td>
                <td className="p-2">{r.credits}</td>
                <td className="p-2">{r.teacher || "–"}</td>
                <td className="p-2">{slotText(r) || "–"}</td>
                <td className="p-2">{r.seatsLeft} of {r.seatLimit}</td>
                <td className="p-2">{r.prereqs.length === 0 ? "None" : <Badge tone={r.prereqsMet ? "green" : "red"}>{r.prereqsMet ? "Met" : "Not met"}: {r.prereqs.join(", ")}</Badge>}</td>
                <td className="p-2">
                  {r.registered ? <Badge tone="green">Registered</Badge> : (
                    <>
                      <button type="button" className={field} disabled={!!r.blocked || busy === r.sectionId} onClick={() => change(r)} aria-label={`Register ${r.label}`}>Register</button>
                      {r.blocked && <p className="mt-1 max-w-56 text-xs text-muted">{r.blocked}</p>}
                      {!r.blocked && clashWith(r) && <p className="mt-1 max-w-56 text-xs text-amber-800">Clashes with {clashWith(r)}.</p>}
                    </>
                  )}
                </td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={7} className="p-4 text-muted">No courses match.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
