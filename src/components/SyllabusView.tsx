"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Heading, RichTextEditor, Table, Text } from "./ui";
import { MiniCalendar } from "./CourseHome";
import { saveSyllabusAction } from "@/actions/syllabus";
import { fmtDateTime } from "@/lib/format";
import type { loadSyllabus } from "@/data/syllabus";
import { cleanHtml } from "@/lib/sanitize";

type Data = Awaited<ReturnType<typeof loadSyllabus>>;

// The syllabus text, then the Course Summary table. Teachers can edit the text in place.
export default function SyllabusView({ data }: { data: Data }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(data.bodyHtml);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const r = await saveSyllabusAction(data.sectionId, body).finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    setError("");
    setEditing(false);
    router.refresh();
  };
  const jump = () => document.getElementById("syllabus-today")?.scrollIntoView({ behavior: "smooth", block: "center" });

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 16px", gap: 12 }}>
        <Heading level="h1">Syllabus</Heading>
        {data.canEdit && !editing && <Button onClick={() => { setBody(data.bodyHtml); setEditing(true); }}>Edit</Button>}
      </div>

      {editing ? (
        <form onSubmit={(e) => e.preventDefault()} aria-label="Edit syllabus" style={{ display: "grid", gap: 12, maxWidth: 820 }}>
          <RichTextEditor label="Syllabus content" value={body} onChange={setBody} sectionId={data.sectionId} />
          {error && <Text color="danger" as="p" role="alert">{error}</Text>}
          <div style={{ display: "flex", gap: 8 }}>
            <Button onClick={() => { setEditing(false); setError(""); }}>Cancel</Button>
            <Button color="primary" onClick={save} interaction={busy ? "disabled" : "enabled"}>Save</Button>
          </div>
        </form>
      ) : data.bodyHtml ? (
        <div className="rich-text" dangerouslySetInnerHTML={{ __html: cleanHtml(data.bodyHtml) }} />
      ) : (
        <Text color="secondary" as="p">{data.canEdit ? "No syllabus yet. Use Edit to add one." : "No syllabus yet."}</Text>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "32px 0 8px" }}>
        <Heading level="h2">Course Summary</Heading>
        {data.todayRow >= 0 && <Button onClick={jump}>Jump to Today</Button>}
      </div>
      {data.rows.length ? (
        <Table caption="Course Summary">
          <Table.Head>
            <Table.Row>
              <Table.ColHeader id="sy-date">Date</Table.ColHeader>
              <Table.ColHeader id="sy-title">Details</Table.ColHeader>
              <Table.ColHeader id="sy-pts">Points</Table.ColHeader>
            </Table.Row>
          </Table.Head>
          <Table.Body>
            {data.rows.map((r, i) => (
              <Table.Row key={r.id}>
                <Table.Cell>
                  {i === data.todayRow && <span id="syllabus-today" />}
                  {r.dueAt ? fmtDateTime(r.dueAt) : "No due date"}
                </Table.Cell>
                <Table.Cell>
                  <Link href={`/courses/${data.sectionId}/assignments/${r.id}`} style={{ color: "var(--brand)", fontWeight: 700 }}>{r.title}</Link>
                  {r.group && <Text size="small" color="secondary"> · {r.group}</Text>}
                </Table.Cell>
                <Table.Cell>{r.points}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      ) : <Text color="secondary" as="p">No assignments yet.</Text>}

      <div style={{ maxWidth: 260, marginTop: 24 }}><MiniCalendar c={data.calendar} /></div>
    </>
  );
}
