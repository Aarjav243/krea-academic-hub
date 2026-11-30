"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Checkbox, DateField, Heading, RichTextEditor, SimpleSelect, Text, TextInput } from "./ui";
import { saveDiscussionAction } from "@/actions/discussions";
import type { loadDiscussionForm } from "@/data/discussions";

type Data = Awaited<ReturnType<typeof loadDiscussionForm>>;

// New or edit discussion. When "graded" is ticked the points, due date and rubric appear; they live on the assignment the discussion owns.
export default function DiscussionForm({ data }: { data: Data }) {
  const router = useRouter();
  const v = data.value;
  const [title, setTitle] = useState(v.title);
  const [body, setBody] = useState(v.bodyHtml);
  const [mode, setMode] = useState(v.anonymous);
  const [first, setFirst] = useState(v.mustReplyFirst);
  const [likes, setLikes] = useState(v.allowLiking);
  const [peer, setPeer] = useState(v.peerReview);
  const [published, setPublished] = useState(v.published);
  const [graded, setGraded] = useState(v.graded);
  const [points, setPoints] = useState(String(v.points));
  const [due, setDue] = useState(v.dueAt);
  const [from, setFrom] = useState(v.delayedPostAt);
  const [lock, setLock] = useState(v.lockAt);
  const [rubricId, setRubricId] = useState(String(v.rubricId ?? ""));
  const [byRubric, setByRubric] = useState(v.rubricForGrading);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const back = `/courses/${data.sectionId}/discussions`;

  const save = async () => {
    setBusy(true);
    const r = await saveDiscussionAction(data.sectionId, data.id, {
      title, bodyHtml: body, anonymous: mode, mustReplyFirst: first, allowLiking: likes, published, peerReview: peer, graded, points: Number(points),
      dueAt: due, delayedPostAt: from, lockAt: lock, rubricId: graded && rubricId ? Number(rubricId) : null, rubricForGrading: graded && !!rubricId && byRubric,
    }).finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    router.push(`${back}/${r.id}`);
  };

  return (
    <form onSubmit={(e) => e.preventDefault()} aria-label={data.id ? "Edit discussion" : "New discussion"} style={{ display: "grid", gap: 16, maxWidth: 820 }}>
      <Heading level="h1">{data.id ? "Edit Discussion" : "New Discussion"}</Heading>
      <TextInput layout="stacked" renderLabel="Topic Title" value={title} onChange={(_e, x) => setTitle(x)} />
      <RichTextEditor label="Details" value={body} onChange={setBody} sectionId={data.sectionId} />
      <SimpleSelect renderLabel="Anonymous Discussion" value={mode} onChange={(_e, d) => setMode(d.value as typeof mode)}>
        <SimpleSelect.Option id="a-off" value="off">Off: students post under their names</SimpleSelect.Option>
        <SimpleSelect.Option id="a-partial" value="partial">Partial: students may post anonymously</SimpleSelect.Option>
        <SimpleSelect.Option id="a-full" value="full">Full: all students are anonymous to each other</SimpleSelect.Option>
      </SimpleSelect>
      <div>
        <Checkbox label="Users must post before seeing replies" checked={first} onChange={(e) => setFirst(e.target.checked)} />
        <Checkbox label="Allow liking" checked={likes} onChange={(e) => setLikes(e.target.checked)} />
        <Checkbox label="Require peer reviews" checked={peer} onChange={(e) => setPeer(e.target.checked)} />
      </div>
      <fieldset style={{ border: "1px solid var(--border)", padding: 12 }}>
        <legend><Text weight="bold">Assignment</Text></legend>
        <Checkbox label="Graded" checked={graded} disabled={data.hasGrades} onChange={(e) => setGraded(e.target.checked)} />
        {data.hasGrades && <div><Text size="small" color="secondary">This discussion already has grades, so it stays graded.</Text></div>}
        {graded && (
          <div style={{ display: "grid", gap: 12, marginTop: 8 }}>
            <TextInput layout="stacked" renderLabel="Points Possible" width="8rem" value={points} onChange={(_e, x) => setPoints(x)} />
            <DateField label="Due" value={due} onChange={setDue} />
            <SimpleSelect renderLabel="Rubric" value={rubricId} onChange={(_e, d) => setRubricId(String(d.value))}>
              <SimpleSelect.Option id="r-none" value="">(no rubric)</SimpleSelect.Option>
              {data.rubrics.map((r) => <SimpleSelect.Option key={r.id} id={`r${r.id}`} value={String(r.id)}>{r.title}</SimpleSelect.Option>)}
            </SimpleSelect>
            {rubricId && <Checkbox label="Use this rubric for assignment grading" checked={byRubric} onChange={(e) => setByRubric(e.target.checked)} />}
          </div>
        )}
      </fieldset>
      <DateField label="Available from (optional)" value={from} onChange={setFrom} />
      <DateField label="Lock on (optional)" value={lock} onChange={setLock} />
      <Checkbox label="Published" checked={published} onChange={(e) => setPublished(e.target.checked)} />
      {error && <Text color="danger" as="p" role="alert">{error}</Text>}
      <div style={{ display: "flex", gap: 8 }}>
        <Button onClick={() => router.push(data.id ? `${back}/${data.id}` : back)}>Cancel</Button>
        <Button color="primary" onClick={save} interaction={busy ? "disabled" : "enabled"}>Save</Button>
      </div>
    </form>
  );
}
