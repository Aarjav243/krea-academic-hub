"use client";

import { useState } from "react";
import { Select, Tag } from "@instructure/ui";

// The "Assign To" box, like Canvas: type to filter, pick from the list, each pick becomes a removable tag.
export default function TokenField({ label, options, value, onChange }: { label: string; options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const shown = options.filter((o) => !value.includes(o) && o.toLowerCase().includes(text.toLowerCase()));
  return (
    <div style={{ marginBottom: 12 }}>
      <Select
        renderLabel={label}
        assistiveText="Type or use the arrow keys to pick a name"
        inputValue={text}
        isShowingOptions={open}
        onInputChange={(e) => { setText(e.target.value); setOpen(true); }}
        onRequestShowOptions={() => setOpen(true)}
        onRequestHideOptions={() => setOpen(false)}
        onRequestHighlightOption={(_e, { id }) => setHighlighted(id ?? null)}
        onRequestSelectOption={(_e, { id }) => { if (id) onChange([...value, String(id)]); setText(""); setOpen(false); }}
        renderBeforeInput={value.map((v) => <Tag key={v} text={v} dismissible margin="xxx-small" onClick={() => onChange(value.filter((x) => x !== v))} />)}
      >
        {shown.length ? shown.map((o) => <Select.Option key={o} id={o} isHighlighted={o === highlighted}>{o}</Select.Option>) : <Select.Option id="none" isDisabled>No matches</Select.Option>}
      </Select>
    </div>
  );
}
