"use client";

import { DateTimeInput } from "@instructure/ui";

// Canvas's own date + time input with the calendar popup. `value` is an ISO string, or "" when empty.
export default function DateField({ label, value, onChange }: { label: string; value: string; onChange: (iso: string) => void }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <DateTimeInput
        description={<span style={{ fontWeight: 700 }}>{label}</span>}
        dateRenderLabel="Date"
        timeRenderLabel="Time"
        prevMonthLabel="Previous month"
        nextMonthLabel="Next month"
        invalidDateTimeMessage="That is not a valid date"
        locale="en-US"
        timezone="UTC" // the whole site shows clock times as UTC (see lib/format.ts), so what is typed is what everyone sees
        layout="columns"
        value={value || undefined}
        onChange={(_e, iso) => onChange(iso ?? "")}
      />
    </div>
  );
}
