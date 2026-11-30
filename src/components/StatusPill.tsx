"use client";

import { Pill } from "@instructure/ui";

const COLOR = { PRESENT: "success", ABSENT: "danger", LEAVE: "info" } as const;
const TEXT = { PRESENT: "Present", ABSENT: "Absent", LEAVE: "Leave" } as const;

export default function StatusPill({ status }: { status: keyof typeof COLOR }) {
  return <Pill color={COLOR[status]}>{TEXT[status]}</Pill>;
}
