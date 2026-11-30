"use client";

import { useState } from "react";
import Link from "next/link";
import { Alert, Button, DateField, EmptyState, Heading, Pill, Text, TextInput, useToast } from "./ui";
import { cancelLiveAction, scheduleLiveAction } from "@/actions/live";
import { fmtDateTime } from "@/lib/format";
import type { loadLive, loadRoom } from "@/data/live";

const box = { border: "1px solid var(--border)", borderRadius: 4 } as const;

// 5.6: scheduled live classes, finished ones and recordings. ponytail: a demo, no real video service behind it.
export function LiveView({ data }: { data: Awaited<ReturnType<typeof loadLive>> }) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [minutes, setMinutes] = useState("60");
  const schedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await scheduleLiveAction(data.sectionId, { title, startsAt, minutes: Number(minutes) });
    if (r.error) return toast(r.error, "error");
    setTitle(""); setStartsAt("");
    toast("Class scheduled.", "success");
  };
  const cancel = async (id: number) => {
    const r = await cancelLiveAction(data.sectionId, id);
    toast(r.error ?? "Class cancelled.", r.error ? "error" : "success");
  };
  const join = (id: number) => (data.canJoin ? <Button as={Link} href={`/courses/${data.sectionId}/bigbluebutton/${id}`} color="primary" size="small">Join</Button> : <Button size="small" interaction="disabled">Join</Button>);
  return (
    <>
      <Heading level="h1" margin="0 0 small">BigBlueButton</Heading>
      <Alert variant="info" margin="0 0 medium">Demo: no real video call happens here. The room shows who would be in the class.</Alert>
      {data.canSchedule && (
        <form onSubmit={schedule} aria-label="Schedule a live class" style={{ display: "grid", gap: 4, maxWidth: 520, margin: "0 0 24px" }}>
          <TextInput renderLabel="Class title" value={title} onChange={(_e, v) => setTitle(v)} />
          <DateField label="Starts" value={startsAt} onChange={setStartsAt} />
          <TextInput renderLabel="Minutes" value={minutes} onChange={(_e, v) => setMinutes(v)} />
          <div style={{ marginTop: 8 }}><Button type="submit" color="primary">Schedule class</Button></div>
        </form>
      )}
      <Heading level="h2" margin="0 0 x-small">Coming up</Heading>
      {data.coming.length ? (
        <ul aria-label="Coming up" style={{ listStyle: "none", margin: "0 0 24px", padding: 0, ...box }}>
          {data.coming.map((c, i) => (
            <li key={c.id} style={{ padding: "12px 16px", borderTop: i ? "1px solid var(--border)" : undefined, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <div>
                <Text weight="bold">{c.title}</Text> {c.state === "live" && <Pill color="success">Live now</Pill>}
                <div><Text size="small" color="secondary">{fmtDateTime(c.startsAt)} · {c.minutes} minutes</Text></div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                {join(c.id)}
                {data.canSchedule && <Button size="small" onClick={() => cancel(c.id)} aria-label={`Cancel ${c.title}`}>Cancel</Button>}
              </div>
            </li>
          ))}
        </ul>
      ) : <div style={{ margin: "0 0 24px" }}><EmptyState title="No classes coming up" message="A teacher can schedule a live class here." /></div>}
      <Heading level="h2" margin="0 0 x-small">Past classes</Heading>
      {data.finished.length ? (
        <ul aria-label="Past classes" style={{ listStyle: "none", margin: "0 0 24px", padding: 0, ...box }}>
          {data.finished.map((c, i) => (
            <li key={c.id} style={{ padding: "12px 16px", borderTop: i ? "1px solid var(--border)" : undefined }}>
              <Text weight="bold">{c.title}</Text>
              <div><Text size="small" color="secondary">{fmtDateTime(c.startsAt)} · {c.minutes} minutes</Text></div>
            </li>
          ))}
        </ul>
      ) : <Text as="p" color="secondary">No past classes.</Text>}
      <Heading level="h2" margin="large 0 x-small">Recordings</Heading>
      {data.recordings.length ? (
        <ul aria-label="Recordings" style={{ listStyle: "none", margin: 0, padding: 0, ...box }}>
          {data.recordings.map((r, i) => (
            <li key={r.id} style={{ padding: "12px 16px", borderTop: i ? "1px solid var(--border)" : undefined }}>
              <Text weight="bold">{r.title}</Text>
              <div><Text size="small" color="secondary">{fmtDateTime(r.recordedAt)} · {r.minutes} minutes · demo recording, it does not play</Text></div>
            </li>
          ))}
        </ul>
      ) : <Text as="p" color="secondary">No recordings yet.</Text>}
    </>
  );
}

// The fake room: a stage and the people who would be in it.
export function RoomView({ data }: { data: Awaited<ReturnType<typeof loadRoom>> }) {
  return (
    <>
      <Heading level="h1" margin="0 0 x-small">{data.title}</Heading>
      <Text as="p" size="small" color="secondary">{fmtDateTime(data.startsAt)} · {data.minutes} minutes · demo room, nobody is really connected</Text>
      <div style={{ display: "flex", gap: 24, alignItems: "flex-start", flexWrap: "wrap", margin: "16px 0" }}>
        <div role="img" aria-label="Presentation area" style={{ flex: 2, minWidth: 320, height: 320, background: "#273540", color: "#fff", borderRadius: 4, display: "grid", placeItems: "center", textAlign: "center", padding: 16 }}>
          <div><div style={{ fontSize: 22, fontWeight: 700 }}>{data.title}</div><div>The moderator&apos;s slides would show here.</div></div>
        </div>
        <section aria-label="Participants" style={{ flex: 1, minWidth: 220, ...box, padding: 16 }}>
          <Heading level="h2" margin="0 0 small">Participants ({data.people.length})</Heading>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {data.people.map((p) => (
              <li key={p.id} style={{ padding: "4px 0" }}>
                <Text weight={p.role === "You" ? "bold" : "normal"}>{p.name}</Text> <Pill color={p.role === "Moderator" ? "info" : "primary"}>{p.role}</Pill>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <Button as={Link} href={`/courses/${data.sectionId}/bigbluebutton`}>Leave room</Button>
    </>
  );
}
