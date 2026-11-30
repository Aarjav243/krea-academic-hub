"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Pill, Text, useToast } from "./ui";
import SortableTable, { type Column } from "./SortableTable";
import { decideLeaveAction } from "@/actions/leave";
import type { LeaveView } from "@/data/leave";

const COLOR = { PENDING: "info", APPROVED: "success", REJECTED: "danger" } as const;
const TEXT = { PENDING: "Pending", APPROVED: "Approved", REJECTED: "Rejected" } as const;
const word = (d: "APPROVED" | "REJECTED") => (d === "APPROVED" ? "Approved" : "Rejected");

// Leave requests with the decision for each course and the admin's. With `decide`, staff also get Approve / Reject.
export default function LeaveTable({ leaves, decide = false, showStudent = false }: { leaves: LeaveView[]; decide?: boolean; showStudent?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<number | null>(null);
  const act = async (id: number, d: "APPROVED" | "REJECTED") => {
    setBusy(id);
    const r = await decideLeaveAction(id, d);
    setBusy(null);
    if (r.error) return toast(r.error, "error");
    toast(`Request ${d === "APPROVED" ? "approved" : "rejected"}.`);
    router.refresh();
  };
  const columns: Column<LeaveView>[] = [
    ...(showStudent
      ? [{ id: "student", label: "Student", render: (l: LeaveView) => <>{l.student}<br /><Text size="small" color="secondary">{l.rollNo}</Text></>, sortValue: (l: LeaveView) => l.student }]
      : []),
    { id: "dates", label: "Dates", render: (l) => (l.from === l.to ? l.from : `${l.from} to ${l.to}`), sortValue: (l) => l.id },
    { id: "reason", label: "Reason", render: (l) => <>{l.reason}{l.file && <><br /><Text size="small" color="secondary">File: {l.file}</Text></>}</> },
    {
      id: "courses",
      label: "Courses",
      render: (l) =>
        l.courses.length
          ? l.courses.map((c) => <div key={c.sectionId}>{c.name}: {c.decision ? `${word(c.decision)} by ${c.by}` : "Waiting for the professor"}</div>)
          : "No classes missed in these dates",
    },
    { id: "admin", label: "Admin", render: (l) => (l.admin ? `${word(l.admin.decision)} by ${l.admin.by}` : "Waiting") },
    { id: "status", label: "Status", render: (l) => <Pill color={COLOR[l.status]}>{TEXT[l.status]}</Pill>, sortValue: (l) => l.status },
    ...(decide
      ? [{
          id: "act",
          label: "Decision",
          render: (l: LeaveView) =>
            l.canDecide && (
              <span style={{ display: "inline-flex", gap: 8 }}>
                <Button size="small" color="success" interaction={busy === l.id ? "disabled" : "enabled"} onClick={() => act(l.id, "APPROVED")}>Approve</Button>
                <Button size="small" color="danger" interaction={busy === l.id ? "disabled" : "enabled"} onClick={() => act(l.id, "REJECTED")}>Reject</Button>
              </span>
            ),
        }]
      : []),
  ];
  return <SortableTable caption="Leave requests" columns={columns} rows={leaves} rowKey={(l) => l.id} pageSize={20} />;
}
