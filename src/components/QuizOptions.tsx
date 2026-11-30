"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Checkbox, DateField, Heading, RichTextEditor, SimpleSelect, Text, TextInput, useToast } from "./ui";
import { saveQuizAction } from "@/actions/quizzes";
import type { QuizValue } from "@/data/quizzes";

type Props = { sectionId: number; id: number | null; kind: "classic" | "new"; hasGrades: boolean; value: QuizValue; embedded?: boolean };

const TYPES: [string, string][] = [["graded", "Graded Quiz"], ["practice", "Practice Quiz"], ["graded_survey", "Graded Survey"], ["survey", "Ungraded Survey"]];
const POLICIES: [string, string][] = [["highest", "Keep the highest"], ["latest", "Keep the latest"], ["average", "Keep the average"]];
const SHOW: [string, string][] = [["never", "Never"], ["after_attempt", "After each attempt"], ["after_last", "After the last attempt (or when the quiz closes)"]];

// Quiz settings: type, time limit, attempts, what students may see, and when it is open. Used for a new quiz and for the Options / Settings tab.
export default function QuizOptions({ sectionId, id, kind, hasGrades, value: v, embedded }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState(v);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof QuizValue>(k: K, x: QuizValue[K]) => setF((p) => ({ ...p, [k]: x }));
  const base = `/courses/${sectionId}/quizzes`;
  const pick = (label: string, key: "quizType" | "scoringPolicy" | "showCorrect", list: [string, string][]) => (
    <SimpleSelect renderLabel={label} value={f[key]} onChange={(_e, d) => set(key, String(d.value))}>
      {list.map(([val, text]) => <SimpleSelect.Option key={val} id={`${key}-${val}`} value={val}>{text}</SimpleSelect.Option>)}
    </SimpleSelect>
  );

  const save = async () => {
    setBusy(true);
    const r = await saveQuizAction(sectionId, id, kind, f).finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    setError("");
    if (id) { toast("Quiz saved."); router.refresh(); } else router.push(`${base}/${r.id}/edit`);
  };

  return (
    <form onSubmit={(e) => e.preventDefault()} aria-label={id ? "Quiz settings" : "New quiz"} style={{ display: "grid", gap: 16, maxWidth: 820 }}>
      {!embedded && <Heading level="h1">{kind === "new" ? "New Quiz (New Quizzes)" : "New Quiz"}</Heading>}
      <TextInput layout="stacked" renderLabel="Quiz Title" value={f.title} onChange={(_e, x) => set("title", x)} />
      <RichTextEditor label="Quiz Instructions" value={f.bodyHtml} onChange={(x) => set("bodyHtml", x)} sectionId={sectionId} />
      {pick("Quiz Type", "quizType", TYPES)}
      {hasGrades && <Text size="small" color="secondary">This quiz already has grades, so it stays graded.</Text>}
      {pick("Quiz Score to Keep", "scoringPolicy", POLICIES)}
      {pick("Let Students See the Correct Answers", "showCorrect", SHOW)}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <TextInput layout="stacked" renderLabel="Time Limit (minutes, empty for none)" width="16rem" value={f.timeLimitMin} onChange={(_e, x) => set("timeLimitMin", x)} />
        <TextInput layout="stacked" renderLabel="Allowed Attempts (0 for unlimited)" width="16rem" value={f.allowedAttempts} onChange={(_e, x) => set("allowedAttempts", x)} />
        <TextInput layout="stacked" renderLabel="Access Code (optional)" width="14rem" value={f.accessCode} onChange={(_e, x) => set("accessCode", x)} />
      </div>
      <div>
        <Checkbox label="Shuffle Answers" checked={f.shuffleAnswers} onChange={(e) => set("shuffleAnswers", e.target.checked)} />
        <Checkbox label="Show one question at a time" checked={f.oneAtATime} onChange={(e) => set("oneAtATime", e.target.checked)} />
      </div>
      <DateField label="Due" value={f.dueAt} onChange={(x) => set("dueAt", x)} />
      <DateField label="Available from" value={f.availableFrom} onChange={(x) => set("availableFrom", x)} />
      <DateField label="Until" value={f.availableUntil} onChange={(x) => set("availableUntil", x)} />
      <Checkbox label="Published" checked={f.published} onChange={(e) => set("published", e.target.checked)} />
      {error && <Text color="danger" as="p" role="alert">{error}</Text>}
      <div style={{ display: "flex", gap: 8 }}>
        {!embedded && <Button onClick={() => router.push(base)}>Cancel</Button>}
        <Button color="primary" onClick={save} interaction={busy ? "disabled" : "enabled"}>Save</Button>
      </div>
    </form>
  );
}
