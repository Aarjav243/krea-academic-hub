"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Checkbox, DateField, Heading, RichTextEditor, SimpleSelect, Text, TextInput, TokenField, Tray } from "./ui";
import LinkButton from "./LinkButton";
import { saveAssignmentAction } from "@/actions/assignments";
import { fmtDateTime } from "@/lib/format";
import type { loadAssignmentForm } from "@/data/assignments";

type Data = Awaited<ReturnType<typeof loadAssignmentForm>>;
type Ovr = Data["value"]["overrides"][number];

const TYPES = [["file", "File upload"], ["text", "Text entry"], ["url", "Website URL"]] as const;
const SHOW = (iso: string) => (iso ? fmtDateTime(new Date(iso)) : "none");

// The Canvas assignment edit page. "Manage Assign To" opens a tray for the dates everyone gets and for a different date for chosen students.
export default function AssignmentForm({ data }: { data: Data }) {
  const router = useRouter();
  const v = data.value;
  const [title, setTitle] = useState(v.title);
  const [body, setBody] = useState(v.bodyHtml);
  const [points, setPoints] = useState(String(v.points));
  const [groupId, setGroupId] = useState(String(v.groupId ?? ""));
  const [displayAs, setDisplayAs] = useState(v.displayGradeAs);
  const [types, setTypes] = useState(v.types);
  const [attempts, setAttempts] = useState(v.allowedAttempts == null ? "" : String(v.allowedAttempts));
  const [peer, setPeer] = useState(v.peerReview);
  const [anon, setAnon] = useState(v.anonymousGrading);
  const [rubricId, setRubricId] = useState(String(v.rubricId ?? ""));
  const [byRubric, setByRubric] = useState(v.rubricForGrading);
  const [due, setDue] = useState(v.dueAt);
  const [from, setFrom] = useState(v.availableFrom);
  const [until, setUntil] = useState(v.availableUntil);
  const [overrides, setOverrides] = useState<Ovr[]>(v.overrides);
  const [notify, setNotify] = useState(false);
  const [tray, setTray] = useState(false);
  const [pick, setPick] = useState<string[]>([]);
  const [oDue, setODue] = useState("");
  const [oFrom, setOFrom] = useState("");
  const [oUntil, setOUntil] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const nameOf = (id: number) => data.people.find((p) => p.id === id)?.label ?? String(id);

  const addOverrides = () => {
    const ids = pick.map((l) => data.people.find((p) => p.label === l)!.id);
    setOverrides([...overrides.filter((o) => !ids.includes(o.userId)), ...ids.map((userId) => ({ userId, dueAt: oDue, availableFrom: oFrom, availableUntil: oUntil }))]);
    setPick([]); setODue(""); setOFrom(""); setOUntil("");
  };

  const save = async (publish: boolean) => {
    setBusy(true);
    const r = await saveAssignmentAction(data.sectionId, {
      id: data.id, title, bodyHtml: body, points: Number(points), groupId: groupId ? Number(groupId) : null, displayGradeAs: displayAs, types, allowedAttempts: attempts.trim() ? Number(attempts) : null,
      peerReview: peer, anonymousGrading: anon, rubricId: rubricId ? Number(rubricId) : null, rubricForGrading: !!rubricId && byRubric, dueAt: due, availableFrom: from, availableUntil: until, overrides, publish, notify,
    }).finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    router.push(`/courses/${data.sectionId}/assignments/${r.id}`);
  };

  return (
    <form onSubmit={(e) => e.preventDefault()} aria-label="Edit assignment" style={{ display: "grid", gap: 16, maxWidth: 820 }}>
      <Heading level="h1">{data.id ? "Edit Assignment" : "New Assignment"}</Heading>
      <TextInput layout="stacked" renderLabel="Assignment Name" value={title} onChange={(_e, x) => setTitle(x)} />
      <RichTextEditor label="Description" value={body} onChange={setBody} sectionId={data.sectionId} />
      <TextInput layout="stacked" renderLabel="Points" width="8rem" value={points} onChange={(_e, x) => setPoints(x)} />
      <SimpleSelect renderLabel="Assignment Group" value={groupId} onChange={(_e, d) => setGroupId(String(d.value))}>
        <SimpleSelect.Option id="none" value="">(no group)</SimpleSelect.Option>
        {data.groups.map((g) => <SimpleSelect.Option key={g.id} id={`g${g.id}`} value={String(g.id)}>{g.name}</SimpleSelect.Option>)}
      </SimpleSelect>
      <SimpleSelect renderLabel="Display Grade as" value={displayAs} onChange={(_e, d) => setDisplayAs(String(d.value))}>
        <SimpleSelect.Option id="points" value="points">Points</SimpleSelect.Option>
        <SimpleSelect.Option id="percentage" value="percentage">Percentage</SimpleSelect.Option>
      </SimpleSelect>
      <div>
        <SimpleSelect renderLabel="Rubric" value={rubricId} onChange={(_e, d) => setRubricId(String(d.value))}>
          <SimpleSelect.Option id="r-none" value="">(no rubric)</SimpleSelect.Option>
          {data.rubrics.map((r) => <SimpleSelect.Option key={r.id} id={`r${r.id}`} value={String(r.id)}>{r.title}</SimpleSelect.Option>)}
        </SimpleSelect>
        {rubricId && <Checkbox label="Use this rubric for assignment grading" checked={byRubric} onChange={(e) => setByRubric(e.target.checked)} />}
      </div>
      <fieldset style={{ border: "1px solid var(--border)", padding: 12 }}>
        <legend><Text weight="bold">Submission Type</Text></legend>
        {TYPES.map(([k, label]) => (
          <div key={k}><Checkbox label={label} checked={types.includes(k)} onChange={(e) => setTypes(e.target.checked ? [...types, k] : types.filter((t) => t !== k))} /></div>
        ))}
        <div style={{ marginTop: 8 }}>
          <TextInput layout="stacked" renderLabel="Allowed Attempts (empty = unlimited)" width="14rem" value={attempts} onChange={(_e, x) => setAttempts(x)} />
        </div>
      </fieldset>
      <div>
        <Checkbox label="Require peer reviews" checked={peer} onChange={(e) => setPeer(e.target.checked)} />
        <Checkbox label="Graders cannot see students' names" checked={anon} onChange={(e) => setAnon(e.target.checked)} />
      </div>
      <div>
        <Text weight="bold" as="div">Assign</Text>
        <Text as="p">Everyone · Due: {SHOW(due)} · Available from: {SHOW(from)} · Until: {SHOW(until)}{overrides.length > 0 && ` · ${overrides.length} student${overrides.length > 1 ? "s" : ""} with their own dates`}</Text>
        <Button onClick={() => setTray(true)}>Manage Assign To</Button>
      </div>
      {error && <Text color="danger" as="p" role="alert">{error}</Text>}
      <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "flex-end", borderTop: "1px solid var(--border)", paddingTop: 12 }}>
        {v.published && <Checkbox label="Notify users that this content has changed" checked={notify} onChange={(e) => setNotify(e.target.checked)} />}
        <LinkButton href={`/courses/${data.sectionId}/assignments`}>Cancel</LinkButton>
        {!v.published && <Button interaction={busy ? "disabled" : "enabled"} onClick={() => save(false)}>Save</Button>}
        <Button color="primary" interaction={busy ? "disabled" : "enabled"} onClick={() => save(true)}>{v.published ? "Save" : "Save & Publish"}</Button>
      </div>

      <Tray label="Manage Assign To" open={tray} onDismiss={() => setTray(false)} placement="end" size="regular">
        <div style={{ padding: 16, display: "grid", gap: 12 }}>
          <Heading level="h2">Manage Assign To</Heading>
          <Text weight="bold">Everyone</Text>
          <DateField label="Due" value={due} onChange={setDue} />
          <DateField label="Available from" value={from} onChange={setFrom} />
          <DateField label="Until" value={until} onChange={setUntil} />
          <Text weight="bold">Different dates for some students</Text>
          <TokenField label="Assign To" options={data.people.map((p) => p.label)} value={pick} onChange={setPick} />
          <DateField label="Due" value={oDue} onChange={setODue} />
          <DateField label="Available from" value={oFrom} onChange={setOFrom} />
          <DateField label="Until" value={oUntil} onChange={setOUntil} />
          <div><Button interaction={pick.length ? "enabled" : "disabled"} onClick={addOverrides}>Add</Button></div>
          {overrides.map((o) => (
            <div key={o.userId} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <Text size="small">{nameOf(o.userId)} · Due {SHOW(o.dueAt)}</Text>
              <Button size="small" onClick={() => setOverrides(overrides.filter((x) => x.userId !== o.userId))}>Remove</Button>
            </div>
          ))}
          <div><Button color="primary" onClick={() => setTray(false)}>Apply</Button></div>
        </div>
      </Tray>
    </form>
  );
}
