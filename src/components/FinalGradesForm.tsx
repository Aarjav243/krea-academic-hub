"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Table, Text, TextInput, useToast } from "./ui";
import { submitFinalGradesAction } from "@/actions/final-grades";
import { GRADE_POINTS, TRAJECTORIES, trajectoryLabel, type TrajectoryName } from "@/lib/grades";

type Row = { studentId: number; name: string; rollNo: string; pct: number | null; eligible: boolean; letter: string; trajectory: string };

// Final Grades (task 2.20): pick a letter and a Trajectory for each student, then Submit. Students see them straight away.
export default function FinalGradesForm({ sectionId, rows }: { sectionId: number; rows: Row[] }) {
  const toast = useToast();
  const router = useRouter();
  const [pick, setPick] = useState(() => new Map(rows.map((r) => [r.studentId, { letter: r.letter, trajectory: r.trajectory }])));
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const set = (id: number, k: "letter" | "trajectory", v: string) => setPick(new Map(pick).set(id, { ...pick.get(id)!, [k]: v }));
  const changed = (r: Row) => { const p = pick.get(r.studentId)!; return p.letter !== r.letter || p.trajectory !== r.trajectory; };
  const dirty = rows.filter(changed);
  const changesOld = dirty.some((r) => r.letter);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const half = dirty.find((r) => !pick.get(r.studentId)!.letter || !pick.get(r.studentId)!.trajectory);
    if (half) return setError(`Pick both a letter grade and a Trajectory for ${half.name}.`);
    const res = await submitFinalGradesAction(sectionId, dirty.map((r) => ({ studentId: r.studentId, letter: pick.get(r.studentId)!.letter, trajectory: pick.get(r.studentId)!.trajectory as TrajectoryName })), reason);
    if (res.error) return setError(res.error);
    setError(""); setReason("");
    toast(`Final grades submitted for ${res.saved} student${res.saved === 1 ? "" : "s"}.`);
    router.refresh();
  };
  const select = (r: Row, k: "letter" | "trajectory", options: [string, string][]) => (
    <select aria-label={`${k === "letter" ? "Letter grade" : "Trajectory"} for ${r.name}`} value={pick.get(r.studentId)![k]} onChange={(e) => set(r.studentId, k, e.target.value)}>
      <option value="">–</option>
      {options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
    </select>
  );
  return (
    <form onSubmit={submit} aria-label="Final grades">
      <Table caption="Final grades">
        <Table.Head>
          <Table.Row>
            <Table.ColHeader id="s">Student</Table.ColHeader>
            <Table.ColHeader id="a">Attendance</Table.ColHeader>
            <Table.ColHeader id="l">Letter grade</Table.ColHeader>
            <Table.ColHeader id="t">Trajectory</Table.ColHeader>
          </Table.Row>
        </Table.Head>
        <Table.Body>
          {rows.map((r) => (
            <Table.Row key={r.studentId}>
              <Table.Cell>{r.name}<br /><Text size="small" color="secondary">{r.rollNo}</Text></Table.Cell>
              <Table.Cell>
                {r.pct === null ? "–" : `${r.pct}%`}
                {!r.eligible && <Text as="div" size="small" color="danger">Not eligible for final exam</Text>}
              </Table.Cell>
              <Table.Cell>{select(r, "letter", Object.keys(GRADE_POINTS).map((l) => [l, l]))}</Table.Cell>
              <Table.Cell>{select(r, "trajectory", TRAJECTORIES.map((t) => [t, trajectoryLabel(t)]))}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
      <div style={{ display: "grid", gap: 12, maxWidth: 420, marginTop: 16 }}>
        {changesOld && <TextInput renderLabel="Reason for changing a submitted grade" value={reason} onChange={(_e, v) => setReason(v)} />}
        {error && <Alert variant="error" margin="0">{error}</Alert>}
        <div><Button type="submit" color="primary" interaction={dirty.length ? "enabled" : "disabled"}>Submit final grades{dirty.length ? ` (${dirty.length})` : ""}</Button></div>
      </div>
    </form>
  );
}
