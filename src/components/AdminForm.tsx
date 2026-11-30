"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "./ui";

export const field = "rounded-md border border-line bg-card px-2 py-1.5 text-sm";
export const btn = "rounded-md border border-brand bg-brand px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50";
export const btnLight = "rounded-md border border-line bg-card px-3 py-1.5 text-sm font-semibold disabled:opacity-50";
export const card = "rounded-lg border border-line bg-card p-4";

// Runs a server action, shows its error (or a toast), and refreshes the page. Every admin form and button goes through this.
export function useRun() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (job: () => Promise<{ error?: string }>, done: string) => {
    setBusy(true);
    const r = await job().finally(() => setBusy(false));
    setError(r.error ?? "");
    if (r.error) return false;
    toast(done);
    router.refresh();
    return true;
  };
  return { run, busy, error };
}

export function ActionForm({ action, done, submit, children }: { action: (f: FormData) => Promise<{ error?: string }>; done: string; submit: string; children: React.ReactNode }) {
  const { run, busy, error } = useRun();
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        if (await run(() => action(data), done)) form.reset();
      }}
    >
      {children}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div><button type="submit" className={btn} disabled={busy}>{submit}</button></div>
    </form>
  );
}
