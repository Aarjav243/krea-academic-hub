import { Alert, EmptyState, Heading, Pill, Text } from "./ui";
import { driveLabel } from "@/lib/drive";
import { fmtDateTime } from "@/lib/format";
import type { loadDrive } from "@/data/drive";

const box = { listStyle: "none", margin: "0 0 24px", padding: 0, border: "1px solid var(--border)", borderRadius: 4 } as const;

type Item = Awaited<ReturnType<typeof loadDrive>>["shared"][number];

function Files({ label, items, empty }: { label: string; items: Item[]; empty: string }) {
  return items.length ? (
    <ul aria-label={label} style={box}>
      {items.map((f, i) => (
        <li key={f.id} style={{ padding: "12px 16px", borderTop: i ? "1px solid var(--border)" : undefined, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <div>
            <Text weight="bold">{f.name}</Text>
            <div><Text size="small" color="secondary">Changed {fmtDateTime(f.modifiedAt)}</Text></div>
          </div>
          <Pill>{driveLabel(f.kind)}</Pill>
        </li>
      ))}
    </ul>
  ) : <div style={{ margin: "0 0 24px" }}><EmptyState title={empty} /></div>;
}

// 5.4: a made-up Google Drive. ponytail: no real Google sign-in or sync, only seeded files.
export function DriveView({ data }: { data: Awaited<ReturnType<typeof loadDrive>> }) {
  return (
    <>
      <Heading level="h1" margin="0 0 small">Google Drive</Heading>
      <Alert variant="info" margin="0 0 medium">Demo, not real Google. These files are made up. You can attach them when you hand in work.</Alert>
      <Heading level="h2" margin="0 0 x-small">Shared with this course</Heading>
      <Files label="Shared with this course" items={data.shared} empty="Nothing shared yet" />
      <Heading level="h2" margin="0 0 x-small">My Drive</Heading>
      <Files label="My Drive" items={data.mine} empty="Your Drive is empty" />
    </>
  );
}
