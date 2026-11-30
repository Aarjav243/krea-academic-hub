"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import DateInput from "./DateInput";
import { useToast } from "./ui";
import { changeEnrollmentAction, setWindowAction } from "@/actions/registration";
import type { loadRegistrationAdmin } from "@/data/registration";

type Data = NonNullable<Awaited<ReturnType<typeof loadRegistrationAdmin>>>;
const field = "rounded-md border border-line bg-card px-2 py-1.5 text-sm";
const btn = "rounded-md border border-brand bg-brand px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50";

// The admin side: when registration is open, and adding or dropping a student at any time (a reason is needed and it is logged).
export default function RegistrationAdmin({ data }: { data: Data }) {
  const router = useRouter();
  const toast = useToast();
  const [opens, setOpens] = useState(data.opens);
  const [closes, setCloses] = useState(data.closes);
  const [winError, setWinError] = useState("");
  const [chgError, setChgError] = useState("");
  const [busy, setBusy] = useState(false);

  const saveWindow = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    const r = await setWindowAction(new FormData(e.currentTarget)).finally(() => setBusy(false));
    if (r.error) return setWinError(r.error);
    setWinError("");
    toast("Registration window saved.");
    router.refresh();
  };
  const change = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    const r = await changeEnrollmentAction(new FormData(form)).finally(() => setBusy(false));
    if (r.error) return setChgError(r.error);
    setChgError("");
    form.reset();
    toast("Enrolment changed and logged.");
    router.refresh();
  };

  return (
    <div className="grid max-w-3xl gap-6">
      <h1 className="text-2xl font-semibold">Registration · {data.term}</h1>
      <section aria-label="Registration window" className="rounded-lg border border-line bg-card p-4">
        <h2 className="mb-2 text-lg font-semibold">Registration window</h2>
        <form onSubmit={saveWindow} className="flex flex-wrap items-end gap-4">
          <input type="hidden" name="termId" value={data.termId} />
          <DateInput label="Opens" name="opens" value={opens} onChange={setOpens} />
          <DateInput label="Closes (last day included)" name="closes" value={closes} onChange={setCloses} />
          <button type="submit" className={btn} disabled={busy}>Save window</button>
        </form>
        {winError && <p role="alert" className="mt-2 text-sm text-red-700">{winError}</p>}
        <p className="mt-2 text-sm text-muted">After the window, students can add and drop for 14 days from the day the term starts. After that only you can change it.</p>
      </section>

      <section aria-label="Change an enrolment" className="rounded-lg border border-line bg-card p-4">
        <h2 className="mb-2 text-lg font-semibold">Add or drop a student</h2>
        <form onSubmit={change} className="grid gap-3">
          <div className="flex flex-wrap gap-3">
            <input className={field} name="rollNo" placeholder="Roll number" aria-label="Roll number" required />
            <input className={field} name="section" list="sections" placeholder="Section code" aria-label="Section code" required />
            <datalist id="sections">{data.sections.map((s) => <option key={s} value={s} />)}</datalist>
            <select className={field} name="what" aria-label="Action"><option value="add">Add</option><option value="drop">Drop</option></select>
          </div>
          <input className={field} name="reason" placeholder="Reason (required)" aria-label="Reason" required />
          {chgError && <p role="alert" className="text-sm text-red-700">{chgError}</p>}
          <div><button type="submit" className={btn} disabled={busy}>Save change</button></div>
        </form>
      </section>

      <section aria-label="Recent changes" className="rounded-lg border border-line bg-card p-4">
        <h2 className="mb-2 text-lg font-semibold">Recent changes</h2>
        {data.recent.length === 0 && <p className="text-sm text-muted">Nothing yet.</p>}
        <ul className="grid gap-1 text-sm">
          {data.recent.map((l) => <li key={l.id}>{l.when} · {l.by} · {l.what}{l.reason && ` · ${l.reason}`}</li>)}
        </ul>
      </section>
    </div>
  );
}
