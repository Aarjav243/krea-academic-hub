"use client";

import { useState } from "react";
import { Button, EmptyState, Heading, Text, TextArea, TextInput, useToast } from "./ui";
import { createOutcomeAction, deleteOutcomeAction } from "@/actions/outcomes";
import type { loadOutcomes } from "@/data/outcomes";

type Data = Awaited<ReturnType<typeof loadOutcomes>>;

// The course's learning outcomes. Staff add and delete; everyone else reads. ponytail: no account-level outcomes and no mastery gradebook.
export default function OutcomesView({ data }: { data: Data }) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [mastery, setMastery] = useState("3");
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await createOutcomeAction(data.sectionId, { title, description, masteryPoints: Number(mastery) });
    toast(r.error ?? "Outcome added.", r.error ? "error" : "success");
    if (!r.error) { setTitle(""); setDescription(""); setMastery("3"); }
  };
  const remove = async (id: number, name: string) => {
    if (!confirm(`Delete the outcome "${name}"? Rubric criteria that use it keep their rubric.`)) return;
    const r = await deleteOutcomeAction(data.sectionId, id);
    toast(r.error ?? "Outcome deleted.", r.error ? "error" : "success");
  };
  return (
    <>
      <Heading level="h1" margin="0 0 medium">Outcomes</Heading>
      {data.isStaff && (
        <form onSubmit={add} aria-label="New outcome" style={{ display: "grid", gap: 12, maxWidth: 640, margin: "0 0 24px" }}>
          <TextInput renderLabel="Outcome title" value={title} onChange={(_e, v) => setTitle(v)} />
          <TextArea label="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} height="5rem" />
          <TextInput renderLabel="Mastery points" width="10rem" value={mastery} onChange={(_e, v) => setMastery(v)} />
          <div><Button type="submit" color="primary">Add outcome</Button></div>
        </form>
      )}
      {data.items.length ? (
        <ul aria-label="Outcomes" style={{ listStyle: "none", margin: 0, padding: 0, border: "1px solid var(--border)", borderRadius: 4 }}>
          {data.items.map((o, i) => (
            <li key={o.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "12px 16px", borderTop: i ? "1px solid var(--border)" : undefined }}>
              <div>
                <Text weight="bold">{o.title}</Text>
                {o.description && <div><Text>{o.description}</Text></div>}
                <div><Text size="small" color="secondary">Mastery at {o.masteryPoints} pts · used by {o.used} rubric {o.used === 1 ? "criterion" : "criteria"}</Text></div>
              </div>
              {data.isStaff && <div><Button size="small" onClick={() => remove(o.id, o.title)} aria-label={`Delete outcome ${o.title}`}>Delete</Button></div>}
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No outcomes yet" message={data.isStaff ? "Add one above, then link it to a rubric criterion." : "Your teacher has not added any outcomes."} />}
    </>
  );
}
