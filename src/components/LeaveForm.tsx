"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Text, TextArea, useToast } from "./ui";
import DateInput from "./DateInput";
import { applyLeaveAction } from "@/actions/leave";

// The student's leave form: first day, last day, a reason, and an optional file (a doctor's note, up to 10 MB).
export default function LeaveForm({ initialFrom = "" }: { initialFrom?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialFrom);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    data.set("reason", reason);
    setBusy(true);
    const r = await applyLeaveAction(data).finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    setError("");
    setFrom("");
    setTo("");
    setReason("");
    form.reset();
    toast("Your leave request was sent.");
    router.refresh();
  };

  return (
    <form onSubmit={submit} aria-label="Apply for leave" style={{ display: "grid", gap: 12, maxWidth: 520 }}>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <DateInput label="First day" name="from" value={from} onChange={setFrom} />
        <DateInput label="Last day" name="to" value={to} onChange={setTo} />
      </div>
      <TextArea label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} height="6rem" />
      <label>
        <Text weight="bold" size="small">File (optional)</Text>
        <br />
        <input type="file" name="file" />
      </label>
      {error && <Text color="danger" as="p" role="alert">{error}</Text>}
      <div>
        <Button type="submit" color="primary" interaction={busy ? "disabled" : "enabled"}>Send request</Button>
      </div>
    </form>
  );
}
