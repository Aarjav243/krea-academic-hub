"use client";

import { Heading, ProgressBar, Text } from "./ui";
import type { Bucket, Tracker } from "@/lib/credits";

const list = (title: string, items: { code: string; credits: number }[]) => (
  <>
    <Text weight="bold" as="p">{title} ({items.length})</Text>
    {items.length ? <p style={{ margin: "0 0 8px" }}>{items.map((c) => `${c.code} (${c.credits})`).join(", ")}</p> : <Text as="p" color="secondary">None</Text>}
  </>
);

function BucketCard({ b }: { b: Bucket }) {
  const text = `${b.done} done + ${b.inProgress} in progress of ${b.required} credits`;
  return (
    <section aria-label={b.label} style={{ border: "1px solid var(--border)", borderRadius: 6, padding: 16, margin: "0 0 16px" }}>
      <Heading level="h3" margin="0 0 x-small">{b.label}</Heading>
      <ProgressBar screenReaderLabel={`${b.label} credits`} valueNow={Math.min(b.done, b.required)} valueMax={Math.max(b.required, 1)} renderValue={() => `${b.done}/${b.required}`} formatScreenReaderValue={() => text} meterColor="success" />
      <Text as="p" size="small" color="secondary">{text} · {b.needed} still needed</Text>
      {list("Done", b.doneCourses)}
      {list("In progress", b.inProgressCourses)}
      {list("Required, not taken", b.requiredNotTaken)}
    </section>
  );
}

// The credit tracker (task 2.22): a bar and three lists for each bucket.
export default function TrackerView({ tracker }: { tracker: Tracker }) {
  const { total, buckets } = tracker;
  return (
    <>
      <section aria-label="Total credits" style={{ margin: "0 0 16px" }}>
        <Heading level="h2" margin="0 0 x-small">Total credits</Heading>
        <ProgressBar screenReaderLabel="Total credits" valueNow={Math.min(total.done, total.required)} valueMax={Math.max(total.required, 1)} renderValue={() => `${total.done}/${total.required}`} formatScreenReaderValue={() => `${total.done} of ${total.required} credits done`} meterColor="success" />
        <Text as="p" size="small" color="secondary">{total.done} done · {total.inProgress} in progress · {total.needed} still needed</Text>
      </section>
      {Object.values(buckets).map((b) => <BucketCard key={b.label} b={b} />)}
    </>
  );
}
