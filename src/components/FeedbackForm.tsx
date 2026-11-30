"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "./ui";
import { submitFeedbackAction } from "@/actions/feedback";
import { QUESTIONS } from "@/lib/feedback";

const btn = "rounded-md border border-brand bg-brand px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50";

// One course's feedback form: five questions rated 1 (disagree) to 5 (agree) and an optional comment. It is optional and anonymous.
export default function FeedbackForm({ sectionId, label }: { sectionId: number; label: string }) {
  const router = useRouter();
  const toast = useToast();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    const r = await submitFeedbackAction(sectionId, new FormData(e.currentTarget)).finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    toast(`Thank you. Feedback for ${label} was sent.`);
    router.refresh();
  };

  return (
    <form onSubmit={send} aria-label={`Feedback for ${label}`} className="grid gap-3">
      <p className="text-sm text-muted">This is optional and anonymous: your name is not saved with your answers. 1 is disagree, 5 is agree.</p>
      {QUESTIONS.map((q) => (
        <fieldset key={q.key} className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <legend className="mb-1 text-sm font-semibold">{q.label}</legend>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="flex items-center gap-1 text-sm"><input type="radio" name={q.key} value={n} required />{n}</label>
          ))}
        </fieldset>
      ))}
      <label className="grid gap-1 text-sm font-semibold">Comments (optional)
        <textarea name="comment" rows={3} maxLength={1000} className="rounded-md border border-line bg-card p-2 text-sm font-normal" />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div><button type="submit" className={btn} disabled={busy}>Send feedback</button></div>
    </form>
  );
}
