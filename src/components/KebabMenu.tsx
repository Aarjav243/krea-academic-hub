"use client";

import { IconButton, IconMoreLine, Menu } from "@instructure/ui";

// The three-dots menu on a table row.
export default function KebabMenu({ label, items }: { label: string; items: { label: string; onSelect: () => void }[] }) {
  return (
    <Menu trigger={<IconButton size="small" withBackground={false} withBorder={false} screenReaderLabel={label}><IconMoreLine /></IconButton>}>
      {items.map((i) => <Menu.Item key={i.label} onSelect={i.onSelect}>{i.label}</Menu.Item>)}
    </Menu>
  );
}
