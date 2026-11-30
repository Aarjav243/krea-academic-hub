"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Heading, Modal, Pill, SimpleSelect, Text, TextInput, useToast } from "./ui";
import LinkButton from "./LinkButton";
import { saveGroupAction } from "@/actions/assignments";
import { fmtDateTime } from "@/lib/format";
import type { loadAssignments } from "@/data/assignments";

type Data = Awaited<ReturnType<typeof loadAssignments>>;
type Item = Data["items"][number];

const PILL = { locked: ["Not open yet", "info"], due: ["To do", "primary"], missing: ["Missing", "danger"], submitted: ["Submitted", "success"], graded: ["Graded", "success"], excused: ["Excused", "info"] } as const;

function Status({ item }: { item: Item }) {
  if (!item.status) return <Pill color={item.published ? "success" : "info"}>{item.published ? "Published" : "Unpublished"}</Pill>;
  const [text, color] = PILL[item.status.state];
  return (
    <>
      {item.status.late && <Pill color="warning" margin="0 x-small 0 0">Late</Pill>}
      <Pill color={color}>{item.status.state === "graded" && item.score != null ? `${item.score} / ${item.points}` : text}</Pill>
    </>
  );
}

function Row({ item, sectionId }: { item: Item; sectionId: number }) {
  return (
    <li style={{ display: "flex", gap: 16, alignItems: "center", padding: "12px 16px", borderTop: "1px solid var(--border)" }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <Link href={`/courses/${sectionId}/assignments/${item.id}`} style={{ color: "var(--brand)", fontWeight: 700 }}>{item.title}</Link>
        <div><Text size="small" color="secondary">{item.dueAt ? `Due ${fmtDateTime(item.dueAt)}` : "No due date"} | {item.points} pts</Text></div>
      </div>
      <Status item={item} />
    </li>
  );
}

function Box({ title, note, items, sectionId, action }: { title: string; note?: string; items: Item[]; sectionId: number; action?: React.ReactNode }) {
  return (
    <section aria-label={title} style={{ border: "1px solid var(--border)", borderRadius: 4, marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", background: "var(--head)" }}>
        <Heading level="h3" as="h2">{title}{note && <Text color="secondary" size="small"> · {note}</Text>}</Heading>
        {action}
      </div>
      {items.length ? <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{items.map((i) => <Row key={i.id} item={i} sectionId={sectionId} />)}</ul> : <div style={{ padding: 16 }}><Text color="secondary">Nothing here yet.</Text></div>}
    </section>
  );
}

// Teacher: groups with weights, "+ Assignment", "+ Group". Student: the list by date or by group, each with their own status.
export default function AssignmentsView({ data }: { data: Data }) {
  const router = useRouter();
  const toast = useToast();
  const [by, setBy] = useState<"date" | "type">("date");
  const [group, setGroup] = useState<{ id?: number; name: string; weight: string } | null>(null);
  const [error, setError] = useState("");
  const { sectionId, items, groups, now } = data;

  const saveGroup = async () => {
    const r = await saveGroupAction(sectionId, { id: group!.id, name: group!.name, weight: Number(group!.weight || 0) });
    if (r.error) return setError(r.error);
    setGroup(null);
    setError("");
    toast("Group saved.");
    router.refresh();
  };

  if (data.canEdit) {
    const weighted = groups.some((g) => g.weight > 0);
    const ungrouped = items.filter((i) => !groups.some((g) => g.id === i.groupId));
    return (
      <>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", margin: "0 0 16px" }}>
          <Heading level="h1">Assignments</Heading>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <Button onClick={() => setGroup({ name: "", weight: "0" })}>+ Group</Button>
            <LinkButton href={`/courses/${sectionId}/assignments/new`}>+ Assignment</LinkButton>
          </div>
        </div>
        {groups.map((g) => (
          <Box key={g.id} title={g.name} note={weighted ? `${g.weight}% of total` : undefined} items={items.filter((i) => i.groupId === g.id)} sectionId={sectionId}
            action={<Button size="small" onClick={() => setGroup({ id: g.id, name: g.name, weight: String(g.weight) })}>Edit group</Button>} />
        ))}
        {(ungrouped.length > 0 || !groups.length) && <Box title="Assignments" items={ungrouped} sectionId={sectionId} />}
        <Modal open={group != null} onDismiss={() => setGroup(null)} label={group?.id ? "Edit group" : "New group"} size="small" shouldCloseOnDocumentClick>
          <Modal.Header><Heading level="h2">{group?.id ? "Edit group" : "New group"}</Heading></Modal.Header>
          <Modal.Body>
            <TextInput layout="stacked" display="block" renderLabel="Group name" value={group?.name ?? ""} onChange={(_e, v) => setGroup({ ...group!, name: v })} />
            <div style={{ height: 12 }} />
            <TextInput layout="stacked" display="block" renderLabel="Weight (% of the final grade)" value={group?.weight ?? ""} onChange={(_e, v) => setGroup({ ...group!, weight: v })} />
            {error && <Text color="danger" as="p" role="alert">{error}</Text>}
          </Modal.Body>
          <Modal.Footer>
            <Button onClick={() => setGroup(null)} margin="0 x-small 0 0">Cancel</Button>
            <Button color="primary" onClick={saveGroup}>Save</Button>
          </Modal.Footer>
        </Modal>
      </>
    );
  }

  const dated = (i: Item) => i.dueAt != null;
  const upcoming = items.filter((i) => dated(i) && i.dueAt! >= now);
  const past = items.filter((i) => dated(i) && i.dueAt! < now).reverse();
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", margin: "0 0 16px" }}>
        <Heading level="h1">Assignments</Heading>
        <SimpleSelect renderLabel="Show by" value={by} onChange={(_e, d) => setBy(d.value as "date" | "type")}>
          <SimpleSelect.Option id="date" value="date">Date</SimpleSelect.Option>
          <SimpleSelect.Option id="type" value="type">Type</SimpleSelect.Option>
        </SimpleSelect>
      </div>
      {by === "date" ? (
        <>
          <Box title="Upcoming" items={upcoming} sectionId={sectionId} />
          <Box title="Undated" items={items.filter((i) => !dated(i))} sectionId={sectionId} />
          <Box title="Past" items={past} sectionId={sectionId} />
        </>
      ) : (
        <>
          {groups.filter((g) => items.some((i) => i.groupId === g.id)).map((g) => <Box key={g.id} title={g.name} note={g.weight > 0 ? `${g.weight}% of total` : undefined} items={items.filter((i) => i.groupId === g.id)} sectionId={sectionId} />)}
          {items.some((i) => !groups.some((g) => g.id === i.groupId)) && <Box title="Assignments" items={items.filter((i) => !groups.some((g) => g.id === i.groupId))} sectionId={sectionId} />}
        </>
      )}
    </>
  );
}
