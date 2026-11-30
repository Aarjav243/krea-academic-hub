"use client";

import { useState } from "react";
import { Button, SimpleSelect, Text, TextInput, useToast } from "./ui";
import { saveMarksRuleAction } from "@/actions/attendance";
import type { MarksRule } from "@/lib/attendance";

// Course Settings: how attendance turns into marks (none, all-or-nothing above a threshold, or per class up to a cap).
export default function MarksRuleForm({ sectionId, rule, canEdit }: { sectionId: number; rule: MarksRule; canEdit: boolean }) {
  const toast = useToast();
  const [kind, setKind] = useState(rule.kind);
  const [marks, setMarks] = useState(rule.kind === "ALL_OR_NOTHING" ? String(rule.marks) : "");
  const [threshold, setThreshold] = useState(rule.kind === "ALL_OR_NOTHING" ? String(rule.thresholdPct) : "75");
  const [perClass, setPerClass] = useState(rule.kind === "PER_CLASS" ? String(rule.perClass) : "");
  const [cap, setCap] = useState(rule.kind === "PER_CLASS" ? String(rule.cap) : "");
  const [error, setError] = useState("");
  const n = (v: string) => (v.trim() === "" ? null : Number(v));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await saveMarksRuleAction(sectionId, { kind, marks: n(marks), thresholdPct: n(threshold), perClass: n(perClass), cap: n(cap) });
    if (r.error) return setError(r.error);
    setError("");
    toast("Attendance marks saved.");
  };
  const mode = canEdit ? "enabled" : "readonly";
  return (
    <form onSubmit={save} aria-label="Attendance marks" style={{ display: "grid", gap: 12, maxWidth: 420 }}>
      <SimpleSelect renderLabel="Attendance marks" value={kind} interaction={mode} onChange={(_e, d) => setKind(String(d.value) as MarksRule["kind"])}>
        <SimpleSelect.Option id="NONE" value="NONE">No marks for attendance</SimpleSelect.Option>
        <SimpleSelect.Option id="ALL_OR_NOTHING" value="ALL_OR_NOTHING">All or nothing</SimpleSelect.Option>
        <SimpleSelect.Option id="PER_CLASS" value="PER_CLASS">Per class attended</SimpleSelect.Option>
      </SimpleSelect>
      {kind === "ALL_OR_NOTHING" && (
        <>
          <TextInput renderLabel="Marks" value={marks} interaction={mode} onChange={(_e, v) => setMarks(v)} />
          <TextInput renderLabel="Threshold (% attendance)" value={threshold} interaction={mode} onChange={(_e, v) => setThreshold(v)} />
        </>
      )}
      {kind === "PER_CLASS" && (
        <>
          <TextInput renderLabel="Marks per class" value={perClass} interaction={mode} onChange={(_e, v) => setPerClass(v)} />
          <TextInput renderLabel="Maximum marks" value={cap} interaction={mode} onChange={(_e, v) => setCap(v)} />
        </>
      )}
      {error && <Text color="danger" as="p" role="alert">{error}</Text>}
      {canEdit ? <div><Button type="submit" color="primary">Save</Button></div> : <Text color="secondary">Only the professor can change this.</Text>}
    </form>
  );
}
