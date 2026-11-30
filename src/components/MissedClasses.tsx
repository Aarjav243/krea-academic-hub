"use client";

import SortableTable from "./SortableTable";
import LinkButton from "./LinkButton";

type Missed = { key: string; iso: string; date: string; course: string };

// Classes the student missed that no leave covers, each with a shortcut that fills the leave form with that date.
export default function MissedClasses({ absences }: { absences: Missed[] }) {
  return (
    <SortableTable
      caption="Classes you missed"
      rows={absences}
      rowKey={(a) => a.key}
      columns={[
        { id: "date", label: "Date", render: (a) => a.date, sortValue: (a) => a.iso },
        { id: "course", label: "Course", render: (a) => a.course, sortValue: (a) => a.course },
        { id: "act", label: "Leave", render: (a) => <LinkButton size="small" href={`/leave?from=${a.iso}`}>Apply for leave</LinkButton> },
      ]}
    />
  );
}
