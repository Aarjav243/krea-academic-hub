"use client";

/* eslint-disable @typescript-eslint/no-explicit-any -- an answer has a different shape for every question type (see markQuestion) */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Heading, Pill, SimpleSelect, Text, TextArea, TextInput } from "./ui";
import { finishAttemptAction, previewResultAction, saveAnswersAction } from "@/actions/quizzes";
import type { Q } from "@/lib/quizzes";
import type { loadTake } from "@/data/quizzes";
import { cleanHtml } from "@/lib/sanitize";

type Data = Awaited<ReturnType<typeof loadTake>>;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// One question's answer box(es). The answer shapes are the ones markQuestion reads.
function QInput({ q, value, onChange, name }: { q: Q; value: any; onChange: (v: any) => void; name: string }) {
  const d = q.data;
  const choose = (label: string, id: string, val: string, options: [string, string][], on: (v: string) => void) => (
    <SimpleSelect key={id} renderLabel={label} value={val} onChange={(_e, o) => on(String(o.value))}>
      <SimpleSelect.Option id={`${id}-none`} value="">(choose)</SimpleSelect.Option>
      {options.map(([v, text]) => <SimpleSelect.Option key={v} id={`${id}-${v}`} value={v}>{text}</SimpleSelect.Option>)}
    </SimpleSelect>
  );
  const withKey = (k: string | number, v: any) => onChange({ ...(value ?? {}), [k]: v });
  switch (q.type) {
    case "multiple_choice":
      return <div role="radiogroup" aria-label="Choices" style={{ display: "grid", gap: 6 }}>{d.order.map((i: number) => <label key={i}><input type="radio" name={name} checked={value === i} onChange={() => onChange(i)} /> {d.choices[i]}</label>)}</div>;
    case "multiple_answers":
      return (
        <div role="group" aria-label="Choices" style={{ display: "grid", gap: 6 }}>
          {d.order.map((i: number) => {
            const picked: number[] = Array.isArray(value) ? value : [];
            return <label key={i}><input type="checkbox" checked={picked.includes(i)} onChange={(e) => onChange(e.target.checked ? [...picked, i] : picked.filter((p) => p !== i))} /> {d.choices[i]}</label>;
          })}
        </div>
      );
    case "true_false":
      return <div role="radiogroup" aria-label="Choices" style={{ display: "flex", gap: 16 }}>{[true, false].map((b) => <label key={String(b)}><input type="radio" name={name} checked={value === b} onChange={() => onChange(b)} /> {b ? "True" : "False"}</label>)}</div>;
    case "short_answer": case "numerical": case "formula":
      return <TextInput renderLabel="Your answer" width="20rem" value={String(value ?? "")} onChange={(_e, v) => onChange(v)} />;
    case "essay": return <TextArea label="Your answer" height="10rem" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
    case "file_upload": return <TextArea label="Your answer (in this demo, type a note about your file)" height="5rem" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
    case "fill_multiple_blanks":
      return <div style={{ display: "grid", gap: 8 }}>{d.blanks.map((b: any) => <TextInput key={b.name} renderLabel={b.name} width="20rem" value={String(value?.[b.name] ?? "")} onChange={(_e, v) => withKey(b.name, v)} />)}</div>;
    case "multiple_dropdowns":
      return <div style={{ display: "grid", gap: 8 }}>{d.blanks.map((b: any) => choose(b.name, `${name}-${b.name}`, value?.[b.name] == null ? "" : String(value[b.name]), b.choices.map((c: string, i: number) => [String(i), c]), (v) => withKey(b.name, v === "" ? undefined : Number(v))))}</div>;
    case "matching":
      return <div style={{ display: "grid", gap: 8 }}>{d.lefts.map((l: string, i: number) => choose(l, `${name}-${i}`, String(value?.[i] ?? ""), d.rights.map((r: string) => [r, r]), (v) => withKey(i, v || undefined)))}</div>;
    case "categorization":
      return <div style={{ display: "grid", gap: 8 }}>{d.items.map((item: string) => choose(item, `${name}-${item}`, String(value?.[item] ?? ""), d.categories.map((c: string) => [c, c]), (v) => withKey(item, v || undefined)))}</div>;
    case "ordering":
      return <div style={{ display: "grid", gap: 8 }}>{d.items.map((_: string, i: number) => choose(`Position ${i + 1}`, `${name}-${i}`, String(value?.[i] ?? ""), d.items.map((r: string) => [r, r]), (v) => withKey(i, v || undefined)))}</div>;
    case "hot_spot":
      return (
        <div>
          <Text size="small" color="secondary">Click the picture where the answer is.</Text>
          <div style={{ position: "relative", width: 360, cursor: "crosshair" }}
            onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onChange({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }); }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- the address is typed by the teacher */}
            <img src={d.imageUrl} alt="Click to answer" width={360} style={{ display: "block", border: "1px solid var(--border)" }} />
            {value && <div data-testid="hot-spot-mark" style={{ position: "absolute", left: `${value.x}%`, top: `${value.y}%`, width: 14, height: 14, margin: "-7px 0 0 -7px", borderRadius: 7, background: "#E0061F", border: "2px solid #fff" }} />}
          </div>
        </div>
      );
    case "stimulus":
      return (
        <div style={{ display: "grid", gap: 16 }}>
          {d.children.map((c: Q, i: number) => (
            <fieldset key={i} style={{ border: "1px solid var(--border)", padding: 12, margin: 0 }}>
              <legend><Text weight="bold">Question {i + 1} about the passage</Text></legend>
              <div dangerouslySetInnerHTML={{ __html: cleanHtml(c.data.prompt) }} style={{ margin: "0 0 8px" }} />
              <QInput q={c} name={`${name}-${i}`} value={value?.[i]} onChange={(v) => withKey(i, v)} />
            </fieldset>
          ))}
        </div>
      );
    default: return null; // text only
  }
}

// Taking a quiz (or a teacher's preview of it). Answers are saved as you go; the timer, if any, hands the quiz in when it runs out.
export default function TakeQuiz({ data }: { data: Data }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, any>>(data.answers);
  const [at, setAt] = useState(0);
  const [left, setLeft] = useState<number | null>(data.secondsLeft);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof previewResultAction>>["result"]>();
  const base = `/courses/${data.sectionId}/quizzes/${data.quizId}`;
  const latest = useRef(answers);

  const sending = useRef(false); // a ref, so the timer and a click in the same moment cannot both hand in
  const submit = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      if (data.preview) {
        const r = await previewResultAction(data.sectionId, data.quizId, latest.current);
        return r.error ? setError(r.error) : setResult(r.result);
      }
      const r = await finishAttemptAction(data.sectionId, data.attemptId!, latest.current);
      if (r.error) return setError(r.error);
      router.push(`${base}/attempts/${r.id}`);
    } catch {
      setError("Could not hand in the quiz. Try again.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  const submitRef = useRef(submit);
  useEffect(() => { latest.current = answers; submitRef.current = submit; }); // keep the newest answers for the timer and the saver

  // The clock: one tick a second; at zero the quiz is handed in.
  useEffect(() => {
    if (left == null) return;
    if (left <= 0) { submitRef.current(); return; }
    const t = setTimeout(() => setLeft((s) => (s == null ? s : s - 1)), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(leaving.current), []);

  // Save a moment after the last change.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (data.preview) return;
    const t = setTimeout(async () => { const r = await saveAnswersAction(data.sectionId, data.attemptId!, latest.current); if (r.error) { setError(r.error); leaving.current = setTimeout(() => router.push(base), 2000); } }, 700);
    return () => clearTimeout(t);
  }, [answers, data.preview, data.sectionId, data.attemptId, base, router]);

  const qs = data.questions;
  const numbered = qs.filter((q) => q.type !== "text_only");
  const shown = data.oneAtATime ? qs.slice(at, at + 1) : qs;

  if (result) {
    return (
      <div style={{ display: "grid", gap: 12, maxWidth: 820 }}>
        <Heading level="h1">Preview: {data.title}</Heading>
        <Alert variant="info" margin="0">Preview score: {result.score} / {result.total}{result.pending ? ` (${result.pending} ${result.pending === 1 ? "question needs" : "questions need"} a teacher to mark it)` : ""}. Nothing was saved.</Alert>
        <ol aria-label="Preview results">
          {result.rows.map((r) => <li key={r.id}>{r.mark == null ? "Needs marking" : `${r.mark} / ${r.points}`} · Answer key: {r.key}</li>)}
        </ol>
        <div style={{ display: "flex", gap: 8 }}>
          <Button onClick={() => { setResult(undefined); setAnswers({}); setAt(0); }}>Try again</Button>
          <Button onClick={() => router.push(`${base}/edit`)}>Back to editing</Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => e.preventDefault()} aria-label={data.preview ? "Quiz preview" : "Quiz"} style={{ display: "grid", gap: 20, maxWidth: 820 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <Heading level="h1">{data.preview ? "Preview: " : ""}{data.title}</Heading>
        {left != null && <Pill color={left < 60 ? "danger" : "info"} aria-live="off">Time left: {clock(left)}</Pill>}
      </div>
      {data.preview && <Alert variant="info" margin="0">This is a preview. Answers are marked, but nothing is saved.</Alert>}
      {shown.map((q) => {
        const n = numbered.indexOf(q) + 1;
        return (
          <section key={q.id} aria-label={q.type === "text_only" ? "Note" : `Question ${n}`} style={{ border: "1px solid var(--border)", borderRadius: 4, padding: 16, display: "grid", gap: 12 }}>
            {q.type !== "text_only" && <Text weight="bold">Question {n}{q.points ? <Text color="secondary" weight="normal"> · {q.points} {q.points === 1 ? "pt" : "pts"}</Text> : null}</Text>}
            <div dangerouslySetInnerHTML={{ __html: cleanHtml(String(q.data.prompt ?? "")) }} />
            <QInput q={q} name={`q${q.id}`} value={answers[q.id]} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} />
          </section>
        );
      })}
      {error && <Text color="danger" as="p" role="alert">{error}</Text>}
      <div style={{ display: "flex", gap: 8 }}>
        {data.oneAtATime && <Button interaction={at ? "enabled" : "disabled"} onClick={() => setAt(at - 1)}>Previous</Button>}
        {data.oneAtATime && at < qs.length - 1 && <Button onClick={() => setAt(at + 1)}>Next</Button>}
        {(!data.oneAtATime || at >= qs.length - 1) && <Button color="primary" interaction={busy ? "disabled" : "enabled"} onClick={submit}>Submit Quiz</Button>}
      </div>
    </form>
  );
}
