"use client";

import { Billboard } from "@instructure/ui";

export default function EmptyState({ title, message, action }: { title: string; message?: string; action?: React.ReactNode }) {
  return <Billboard heading={title} headingAs="h2" message={<>{message}{action && <div style={{ marginTop: 12 }}>{action}</div>}</>} />;
}
