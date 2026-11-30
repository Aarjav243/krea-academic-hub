"use client";

import { Text } from "./ui";

// A plain date box: the shared DateField also asks for a time, which a filter or a leave form does not need.
export default function DateInput({ label, value, onChange, name }: { label: string; value: string; onChange: (v: string) => void; name?: string }) {
  return (
    <label style={{ display: "block" }}>
      <Text weight="bold" size="small">{label}</Text>
      <br />
      <input type="date" name={name} value={value} onChange={(e) => onChange(e.target.value)} style={{ font: "inherit", padding: "8px 10px", border: "1px solid #8D959F", borderRadius: 4 }} />
    </label>
  );
}
