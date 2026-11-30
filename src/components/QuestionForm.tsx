"use client";

/* eslint-disable @typescript-eslint/no-explicit-any -- a question's data has a different shape for every type; the server (validateQuestion) is the guard */
import { useState } from "react";
import { Button, Heading, RichTextEditor, ScreenReaderContent, SimpleSelect, Text, TextArea, TextInput } from "./ui";
import { saveQuestionAction } from "@/actions/quizzes";
import { NEW_TYPES, TYPE_NAME, type Q } from "@/lib/quizzes";

type Item = Q & { label?: string };
export type Bank = { id: number; title: string };

// What a new question of each type starts with. Numbers are kept as text while typing and turned into numbers by clean().
const START: Record<string, any> = {
  multiple_choice: { choices: ["", ""], correct: -1 }, multiple_answers: { choices: ["", ""], correct: [] }, true_false: { correct: true }, short_answer: { answers: [""] },
  fill_multiple_blanks: { blanks: [{ name: "", answers: [""] }] }, multiple_dropdowns: { blanks: [{ name: "", choices: ["", ""], correct: -1 }] }, matching: { pairs: [{ left: "", right: "" }, { left: "", right: "" }] },
  categorization: { categories: [{ name: "", items: [""] }, { name: "", items: [""] }] }, ordering: { items: ["", ""] }, numerical: { answer: "", tolerance: "0" },
  formula: { formula: "", variables: [{ name: "x", min: "1", max: "10", decimals: "0" }], tolerance: "0" }, hot_spot: { imageUrl: "/globe.svg", x: "10", y: "10", w: "20", h: "20" },
  stimulus: { children: [] }, group: { bankId: null, count: "1", pointsEach: "1" },
};
const start = (type: string) => structuredClone(START[type] ?? {});
const num = (v: any) => (String(v ?? "").trim() === "" ? NaN : Number(v));
const trimDeep = (v: any): any => (typeof v === "string" ? v.trim() : Array.isArray(v) ? v.map(trimDeep) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trimDeep(x)])) : v);
const hasNaN = (v: any): boolean => (typeof v === "number" ? Number.isNaN(v) : Array.isArray(v) ? v.some(hasNaN) : v && typeof v === "object" ? Object.values(v).some(hasNaN) : false);
const noBlanks = (l: string[]) => l.filter((x) => x !== "");

// The typed-in form turned into what the server stores: text trimmed, numbers made real, empty accepted answers dropped.
function clean(type: string, raw: any): any {
  const d = trimDeep(raw);
  switch (type) {
    case "short_answer": return { ...d, answers: noBlanks(d.answers) };
    case "fill_multiple_blanks": return { ...d, blanks: d.blanks.map((b: any) => ({ ...b, answers: noBlanks(b.answers) })) };
    case "categorization": return { ...d, categories: d.categories.map((c: any) => ({ ...c, items: noBlanks(c.items) })) };
    case "numerical": return { ...d, answer: num(d.answer), tolerance: num(d.tolerance) || 0 };
    case "formula": return { ...d, tolerance: num(d.tolerance) || 0, variables: d.variables.map((v: any) => ({ name: v.name, min: num(v.min), max: num(v.max), decimals: num(v.decimals) || 0 })) };
    case "hot_spot": return { ...d, x: num(d.x), y: num(d.y), w: num(d.w), h: num(d.h) };
    case "group": return { bankId: d.bankId, count: num(d.count), pointsEach: num(d.pointsEach) };
    case "stimulus": return { ...d, children: d.children.map((c: any) => ({ id: 0, type: c.type, points: num(c.points), data: clean(c.type, c.data) })) };
    default: return d;
  }
}

// A list of rows of text boxes, with Remove and Add. Used for choices, pairs, blanks and so on.
function Rows({ label, cols, rows, onChange, onRemove, extra, add }: { label: string; cols: string[]; rows: string[][]; onChange: (r: string[][]) => void; onRemove?: (i: number) => void; extra?: (i: number) => React.ReactNode; add: string }) {
  return (
    <fieldset style={{ border: "1px solid var(--border)", padding: 8, margin: 0 }}>
      <legend><Text weight="bold">{label}</Text></legend>
      {rows.map((r, i) => (
        <div key={i} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
          {cols.map((c, j) => (
            <div key={j} style={{ flex: 1 }}>
              <TextInput display="block" placeholder={c} renderLabel={<ScreenReaderContent>{`${label} ${i + 1}${cols.length > 1 ? ` ${c}` : ""}`}</ScreenReaderContent>} value={r[j] ?? ""}
                onChange={(_e, v) => onChange(rows.map((x, k) => (k === i ? cols.map((_, m) => (m === j ? v : x[m] ?? "")) : x)))} />
            </div>
          ))}
          {extra?.(i)}
          <Button size="small" onClick={() => (onRemove ? onRemove(i) : onChange(rows.filter((_, k) => k !== i)))}>Remove<ScreenReaderContent> {label} {i + 1}</ScreenReaderContent></Button>
        </div>
      ))}
      <Button size="small" onClick={() => onChange([...rows, cols.map(() => "")])}>{add}</Button>
    </fieldset>
  );
}

const Field = ({ label, value, set, width }: { label: string; value: any; set: (v: string) => void; width?: string }) => (
  <TextInput layout="stacked" renderLabel={label} width={width} value={String(value ?? "")} onChange={(_e, v) => set(v)} />
);

// The boxes for one question type. `d` is the question's data; `set` changes some of its fields.
function Fields({ type, d, set, banks }: { type: string; d: any; set: (patch: any) => void; banks: Bank[] }) {
  const choices: string[] = d.choices ?? [];
  const radio = (name: string, checked: boolean, on: () => void, label: string, text: string) => (
    <label style={{ display: "inline-flex", gap: 4, alignItems: "center" }}><input type="radio" name={name} checked={checked} onChange={on} aria-label={label} />{text}</label>
  );
  switch (type) {
    case "multiple_choice": case "multiple_answers": {
      const multi = type === "multiple_answers";
      const isRight = (i: number) => (multi ? (d.correct ?? []).includes(i) : d.correct === i);
      const shift = (i: number) => (multi ? { correct: (d.correct ?? []).filter((c: number) => c !== i).map((c: number) => (c > i ? c - 1 : c)) } : { correct: d.correct === i ? -1 : d.correct > i ? d.correct - 1 : d.correct });
      return (
        <Rows label="Choice" cols={["Choice text"]} rows={choices.map((c) => [c])} add="Add a choice" onChange={(r) => set({ choices: r.map((x) => x[0]) })} onRemove={(i) => set({ choices: choices.filter((_, k) => k !== i), ...shift(i) })}
          extra={(i) => multi
            ? <label style={{ display: "inline-flex", gap: 4 }}><input type="checkbox" checked={isRight(i)} aria-label={`Choice ${i + 1} is correct`} onChange={(e) => set({ correct: e.target.checked ? [...(d.correct ?? []), i] : (d.correct ?? []).filter((c: number) => c !== i) })} />Correct</label>
            : radio("correct", isRight(i), () => set({ correct: i }), `Choice ${i + 1} is correct`, "Correct")} />
      );
    }
    case "true_false":
      return <div role="group" aria-label="Correct answer" style={{ display: "flex", gap: 16 }}>{radio("tf", d.correct === true, () => set({ correct: true }), "Correct answer is True", "True")}{radio("tf", d.correct === false, () => set({ correct: false }), "Correct answer is False", "False")}</div>;
    case "short_answer":
      return <Rows label="Accepted answer" cols={["Accepted answer"]} rows={(d.answers ?? []).map((a: string) => [a])} add="Add another accepted answer" onChange={(r) => set({ answers: r.map((x) => x[0]) })} />;
    case "fill_multiple_blanks":
      return <Rows label="Blank" cols={["Blank name", "Accepted answers, separated by commas"]} rows={d.blanks.map((b: any) => [b.name, b.answers.join(",")])} add="Add a blank" onChange={(r) => set({ blanks: r.map((x) => ({ name: x[0], answers: x[1].split(",") })) })} />;
    case "multiple_dropdowns":
      return <Rows label="Dropdown" cols={["Dropdown name", "Choices, separated by commas", "Number of the correct choice"]} add="Add a dropdown"
        rows={d.blanks.map((b: any) => [b.name, b.choices.join(","), b.correct >= 0 ? String(b.correct + 1) : ""])}
        onChange={(r) => set({ blanks: r.map((x) => ({ name: x[0], choices: x[1].split(","), correct: /^\d+$/.test(x[2]) ? Number(x[2]) - 1 : -1 })) })} />;
    case "matching":
      return <Rows label="Pair" cols={["Left side", "Matching right side"]} rows={d.pairs.map((p: any) => [p.left, p.right])} add="Add a pair" onChange={(r) => set({ pairs: r.map((x) => ({ left: x[0], right: x[1] })) })} />;
    case "categorization":
      return <Rows label="Category" cols={["Category name", "Items, separated by commas"]} rows={d.categories.map((c: any) => [c.name, c.items.join(",")])} add="Add a category" onChange={(r) => set({ categories: r.map((x) => ({ name: x[0], items: x[1].split(",") })) })} />;
    case "ordering":
      return <Rows label="Item" cols={["Item, in the correct order"]} rows={d.items.map((i: string) => [i])} add="Add an item" onChange={(r) => set({ items: r.map((x) => x[0]) })} />;
    case "numerical":
      return <div style={{ display: "flex", gap: 12 }}><Field label="Correct answer" value={d.answer} set={(v) => set({ answer: v })} width="10rem" /><Field label="Margin of error (plus or minus)" value={d.tolerance} set={(v) => set({ tolerance: v })} width="14rem" /></div>;
    case "formula":
      return (
        <div style={{ display: "grid", gap: 12 }}>
          <Text size="small" color="secondary">Write [name] in the question where a variable&apos;s number should show. The formula may use the names, numbers, + - * / and brackets.</Text>
          <Field label="Formula" value={d.formula} set={(v) => set({ formula: v })} />
          <Rows label="Variable" cols={["Name", "From", "To", "Decimals"]} add="Add a variable" rows={d.variables.map((v: any) => [v.name, String(v.min), String(v.max), String(v.decimals)])}
            onChange={(r) => set({ variables: r.map((x) => ({ name: x[0], min: x[1], max: x[2], decimals: x[3] })) })} />
          <Field label="Margin of error (plus or minus)" value={d.tolerance} set={(v) => set({ tolerance: v })} width="14rem" />
        </div>
      );
    case "hot_spot":
      return (
        <div style={{ display: "grid", gap: 12 }}>
          <Field label="Image address" value={d.imageUrl} set={(v) => set({ imageUrl: v })} />
          <Text size="small" color="secondary">The correct area, as percentages of the picture (0 to 100).</Text>
          <div style={{ display: "flex", gap: 12 }}>{(["x", "y", "w", "h"] as const).map((k) => <Field key={k} label={{ x: "Left (x)", y: "Top (y)", w: "Width", h: "Height" }[k]} value={d[k]} set={(v) => set({ [k]: v })} width="7rem" />)}</div>
          <div style={{ position: "relative", width: 300 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- the address is typed by the teacher */}
            <img src={d.imageUrl} alt="" width={300} style={{ display: "block", border: "1px solid var(--border)" }} />
            <div style={{ position: "absolute", left: `${num(d.x) || 0}%`, top: `${num(d.y) || 0}%`, width: `${num(d.w) || 0}%`, height: `${num(d.h) || 0}%`, border: "2px solid #0B874B", background: "rgba(11,135,75,.25)" }} />
          </div>
        </div>
      );
    case "group":
      return (
        <div style={{ display: "grid", gap: 12 }}>
          <SimpleSelect renderLabel="Item bank" value={String(d.bankId ?? "")} onChange={(_e, o) => set({ bankId: Number(o.value) })}>
            <SimpleSelect.Option id="b-none" value="">(choose a bank)</SimpleSelect.Option>
            {banks.map((b) => <SimpleSelect.Option key={b.id} id={`b${b.id}`} value={String(b.id)}>{b.title}</SimpleSelect.Option>)}
          </SimpleSelect>
          <div style={{ display: "flex", gap: 12 }}><Field label="Number of questions to pick" value={d.count} set={(v) => set({ count: v })} width="14rem" /><Field label="Points for each question" value={d.pointsEach} set={(v) => set({ pointsEach: v })} width="12rem" /></div>
        </div>
      );
    case "stimulus": {
      const kids: any[] = d.children ?? [];
      const change = (i: number, patch: any) => set({ children: kids.map((c, k) => (k === i ? { ...c, ...patch } : c)) });
      return (
        <div style={{ display: "grid", gap: 12 }}>
          {kids.map((c, i) => (
            <fieldset key={i} style={{ border: "1px solid var(--border)", padding: 8, margin: 0, display: "grid", gap: 12 }}>
              <legend><Text weight="bold">Question {i + 1} about the passage</Text></legend>
              <SimpleSelect renderLabel={`Question ${i + 1} type`} value={c.type} onChange={(_e, o) => change(i, { type: String(o.value), data: { prompt: c.data.prompt, ...start(String(o.value)) } })}>
                {NEW_TYPES.filter((t) => t !== "stimulus").map((t) => <SimpleSelect.Option key={t} id={`k${i}${t}`} value={t}>{TYPE_NAME[t]}</SimpleSelect.Option>)}
              </SimpleSelect>
              <TextArea label={`Question ${i + 1} text`} value={c.data.prompt ?? ""} onChange={(e) => change(i, { data: { ...c.data, prompt: e.target.value } })} />
              <Field label={`Question ${i + 1} points`} value={c.points} set={(v) => change(i, { points: v })} width="8rem" />
              <Fields type={c.type} d={c.data} set={(p) => change(i, { data: { ...c.data, ...p } })} banks={banks} />
              <div><Button size="small" onClick={() => set({ children: kids.filter((_, k) => k !== i) })}>Remove question {i + 1}</Button></div>
            </fieldset>
          ))}
          <div><Button onClick={() => set({ children: [...kids, { id: 0, type: "multiple_choice", points: "1", data: { prompt: "", ...start("multiple_choice") } }] })}>Add a question to the stimulus</Button></div>
        </div>
      );
    }
    default: return null; // essay, file upload, text only: the question text is all they need
  }
}

// Create or edit one question (in a quiz, or in an item bank). Shown in place of the question list.
export default function QuestionForm({ sectionId, quizId, bankId, type, initial, banks, onClose }: { sectionId: number; quizId?: number; bankId?: number; type: string; initial: Item | null; banks: Bank[]; onClose: (saved: boolean) => void }) {
  const [d, setD] = useState<any>(() => (initial ? structuredClone(initial.data) : { prompt: "", ...start(type) }));
  const [points, setPoints] = useState(String(initial?.points ?? 1));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const own = !["stimulus", "group", "text_only"].includes(type); // the points of the others come from what they hold

  const save = async () => {
    const data = clean(type, d);
    if (hasNaN(data) || (own && !(num(points) >= 0))) return setError("Fill in every number box with a number.");
    setBusy(true);
    const r = await saveQuestionAction(sectionId, { id: initial?.id, quizId, bankId, type, points: own ? num(points) : 0, data }).finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    onClose(true);
  };

  return (
    <form onSubmit={(e) => e.preventDefault()} aria-label={`${initial ? "Edit" : "New"} ${TYPE_NAME[type]} question`} style={{ display: "grid", gap: 16 }}>
      <Heading level="h2">{initial ? "Edit" : "New"} question: {TYPE_NAME[type]}</Heading>
      {type !== "group" && <RichTextEditor label={type === "stimulus" ? "Passage" : "Question"} value={d.prompt ?? ""} onChange={(v) => setD((x: any) => ({ ...x, prompt: v }))} />}
      <Fields type={type} d={d} set={(p) => setD((x: any) => ({ ...x, ...p }))} banks={banks} />
      {own && <Field label="Points" value={points} set={setPoints} width="8rem" />}
      {error && <Text color="danger" as="p" role="alert">{error}</Text>}
      <div style={{ display: "flex", gap: 8 }}>
        <Button onClick={() => onClose(false)}>Cancel</Button>
        <Button color="primary" onClick={save} interaction={busy ? "disabled" : "enabled"}>Update Question</Button>
      </div>
    </form>
  );
}
