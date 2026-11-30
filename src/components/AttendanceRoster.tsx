"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Modal, Pill, SimpleSelect, Text, TextArea, useToast } from "./ui";
import SortableTable, { type Column } from "./SortableTable";
import StatusPill from "./StatusPill";
import { markAttendanceAction } from "@/actions/attendance";

export type RosterRow = {
  studentId: number; name: string; rollNo: string; status: "PRESENT" | "ABSENT" | "LEAVE" | null; source: string; punchedAt: string; device: string; note: string;
  overall: number | null; eligible: boolean; present: number; held: number;
};
type Props = { sessions: { id: number; label: string }[]; sessionId: number | null; rows: RosterRow[]; canMark: boolean };

// The class list for one session. Staff who may mark can flip Present / Absent with a reason.
export default function AttendanceRoster({ sessions, sessionId, rows, canMark }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [busy, startTransition] = useTransition();
  const [edit, setEdit] = useState<{ row: RosterRow; to: "PRESENT" | "ABSENT" } | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const save = () =>
    startTransition(async () => {
      if (sessionId == null || !edit) return;
      const res = await markAttendanceAction(sessionId, edit.row.studentId, edit.to, reason);
      if (res.error) return setError(res.error);
      toast(`${edit.row.name} marked ${edit.to === "PRESENT" ? "Present" : "Absent"}.`);
      setEdit(null);
      router.refresh();
    });

  const columns: Column<RosterRow>[] = [
    { id: "name", label: "Student", render: (r) => <><Text weight="bold">{r.name}</Text><br /><Text size="small" color="secondary">{r.rollNo}</Text></>, sortValue: (r) => r.name },
    { id: "status", label: "Status", render: (r) => (r.status ? <StatusPill status={r.status} /> : ""), sortValue: (r) => r.status ?? "" },
    { id: "source", label: "Source", render: (r) => r.source },
    { id: "punch", label: "Punch", render: (r) => (r.punchedAt ? `${r.punchedAt}${r.device ? ` (${r.device})` : ""}` : "") },
    { id: "note", label: "Reason", render: (r) => r.note },
    { id: "overall", label: "Overall", render: (r) => <>{r.overall === null ? "" : `${r.overall}%`}{!r.eligible && <> <Pill color="danger">Not eligible</Pill></>}</>, sortValue: (r) => r.overall ?? 101 },
    ...(canMark
      ? [{
          id: "mark", label: "Change",
          render: (r: RosterRow) => {
            const to = r.status === "PRESENT" ? ("ABSENT" as const) : ("PRESENT" as const);
            return <Button size="small" onClick={() => { setReason(""); setError(""); setEdit({ row: r, to }); }}>{to === "PRESENT" ? "Mark Present" : "Mark Absent"}</Button>;
          },
        }]
      : []),
  ];

  return (
    <>
      <SimpleSelect renderLabel="Class" value={String(sessionId)} onChange={(_e, d) => router.push(`?session=${d.value}`)} width="24rem">
        {sessions.map((s) => <SimpleSelect.Option key={s.id} id={`s${s.id}`} value={String(s.id)}>{s.label}</SimpleSelect.Option>)}
      </SimpleSelect>
      <div style={{ marginTop: 16 }}>
        <SortableTable caption="Class list" columns={columns} rows={rows} rowKey={(r) => r.studentId} pageSize={25} />
      </div>
      <Modal open={edit !== null} onDismiss={() => setEdit(null)} label={edit ? `Mark ${edit.to === "PRESENT" ? "Present" : "Absent"}` : "Mark attendance"} size="small">
        <Modal.Body>
          {error && <Alert variant="error" margin="0 0 small">{error}</Alert>}
          <Text as="p">{edit?.row.name}: change to <b>{edit?.to === "PRESENT" ? "Present" : "Absent"}</b>. This is saved in the change log.</Text>
          <TextArea label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} height="5rem" />
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={() => setEdit(null)} margin="0 x-small 0 0">Cancel</Button>
          <Button color="primary" interaction={busy ? "disabled" : "enabled"} onClick={save}>Save</Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
