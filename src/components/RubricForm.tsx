"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Heading, SimpleSelect, Text, TextInput } from "./ui";
import { saveRubricAction } from "@/actions/rubrics";
import type { loadRubricForm } from "@/data/rubrics";

type Data = Awaited<ReturnType<typeof loadRubricForm>>;
type Row = { key: string; id: number | null; description: string; points: string; outcomeId: string; ratings: { points: string; description: string }[] };

let seq = 0; // a key that stays with a criterion when another one above it is removed
const blank = (): Row => ({ key: `new${++seq}`, id: null, description: "", points: "4", outcomeId: "", ratings: [{ points: "4", description: "Full marks" }, { points: "0", description: "No marks" }] });

// New or edit rubric: a title, then criteria; each criterion has points and a row of ratings (points + words).
export default function RubricForm({ data }: { data: Data }) {
  const router = useRouter();
  const [title, setTitle] = useState(data.value?.title ?? "");
  const [rows, setRows] = useState<Row[]>(data.value?.criteria.map((c) => ({ key: `old${c.id}`, id: c.id, description: c.description, points: String(c.points), outcomeId: c.outcomeId ? String(c.outcomeId) : "", ratings: c.ratings.map((r) => ({ points: String(r.points), description: r.description })) })) ?? [blank()]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const base = `/courses/${data.sectionId}/rubrics`;

  const setRow = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const setRating = (i: number, k: number, patch: Partial<Row["ratings"][number]>) => setRow(i, { ratings: rows[i].ratings.map((r, j) => (j === k ? { ...r, ...patch } : r)) });

  const save = async () => {
    setBusy(true);
    const r = await saveRubricAction(data.sectionId, data.id, {
      title,
      criteria: rows.map((c) => ({ id: c.id, description: c.description, points: Number(c.points), outcomeId: c.outcomeId ? Number(c.outcomeId) : null, ratings: c.ratings.map((x) => ({ points: Number(x.points), description: x.description })) })),
    }).finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    router.push(`${base}/${r.id}`);
  };

  return (
    <form onSubmit={(e) => e.preventDefault()} aria-label={data.id ? "Edit rubric" : "New rubric"} style={{ display: "grid", gap: 16, maxWidth: 900 }}>
      <Heading level="h1">{data.id ? "Edit Rubric" : "New Rubric"}</Heading>
      <TextInput layout="stacked" renderLabel="Rubric Name" value={title} onChange={(_e, v) => setTitle(v)} />
      {rows.map((c, i) => (
        <fieldset key={c.key} style={{ border: "1px solid var(--border)", padding: 12, display: "grid", gap: 8 }}>
          <legend><Text weight="bold">Criterion {i + 1}</Text></legend>
          <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 240 }}><TextInput renderLabel={`Criterion ${i + 1} description`} value={c.description} onChange={(_e, v) => setRow(i, { description: v })} /></div>
            <div style={{ width: 110 }}><TextInput renderLabel={`Criterion ${i + 1} points`} value={c.points} onChange={(_e, v) => setRow(i, { points: v })} /></div>
            <Button onClick={() => setRows(rows.filter((_, j) => j !== i))} interaction={rows.length > 1 ? "enabled" : "disabled"} aria-label={`Remove criterion ${i + 1}`}>Remove</Button>
          </div>
          {data.outcomes.length > 0 && (
            <SimpleSelect renderLabel={`Criterion ${i + 1} outcome (optional)`} value={c.outcomeId} width="20rem" onChange={(_e, d) => setRow(i, { outcomeId: String(d.value ?? "") })}>
              <SimpleSelect.Option id={`o-${i}-none`} value="">No outcome</SimpleSelect.Option>
              {data.outcomes.map((o) => <SimpleSelect.Option key={o.id} id={`o-${i}-${o.id}`} value={String(o.id)}>{o.title}</SimpleSelect.Option>)}
            </SimpleSelect>
          )}
          {c.ratings.map((x, k) => (
            <div key={k} style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
              <div style={{ width: 110 }}><TextInput renderLabel={`Criterion ${i + 1} rating ${k + 1} points`} value={x.points} onChange={(_e, v) => setRating(i, k, { points: v })} /></div>
              <div style={{ flex: 1, minWidth: 240 }}><TextInput renderLabel={`Criterion ${i + 1} rating ${k + 1} description`} value={x.description} onChange={(_e, v) => setRating(i, k, { description: v })} /></div>
              <Button size="small" onClick={() => setRow(i, { ratings: c.ratings.filter((_, j) => j !== k) })} aria-label={`Remove rating ${k + 1} of criterion ${i + 1}`}>Remove</Button>
            </div>
          ))}
          <div><Button size="small" onClick={() => setRow(i, { ratings: [...c.ratings, { points: "0", description: "" }] })}>Add rating</Button></div>
        </fieldset>
      ))}
      <div><Button onClick={() => setRows([...rows, blank()])}>Add criterion</Button></div>
      {error && <Text color="danger" as="p" role="alert">{error}</Text>}
      <div style={{ display: "flex", gap: 8 }}>
        <Button onClick={() => router.push(data.id ? `${base}/${data.id}` : base)}>Cancel</Button>
        <Button color="primary" onClick={save} interaction={busy ? "disabled" : "enabled"}>{data.id ? "Save" : "Create Rubric"}</Button>
      </div>
    </form>
  );
}
