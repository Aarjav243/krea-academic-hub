"use client";

import { useState } from "react";
import Link from "next/link";
import { EmptyState, Heading, Pill, Text, TextInput } from "./ui";
import LinkButton from "./LinkButton";
import { fmtDateTime } from "@/lib/format";
import type { loadDiscussions } from "@/data/discussions";

type Data = Awaited<ReturnType<typeof loadDiscussions>>;
type Item = Data["items"][number];

const GROUPS = [
  ["Pinned Discussions", (d: Item) => d.pinned && d.state !== "closed"],
  ["Discussions", (d: Item) => !d.pinned && d.state !== "closed"],
  ["Closed for Comments", (d: Item) => d.state === "closed"],
] as const;

// The Canvas discussions list: Pinned, Discussions and Closed groups, with a search box.
export default function DiscussionsView({ data }: { data: Data }) {
  const [q, setQ] = useState("");
  const match = (d: Item) => !q || `${d.title} ${d.preview}`.toLowerCase().includes(q.toLowerCase());
  const shown = data.items.filter(match);
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 16px", gap: 12 }}>
        <Heading level="h1">Discussions</Heading>
        {data.isStaff && <LinkButton href={`/courses/${data.sectionId}/discussions/new`}>+ Discussion</LinkButton>}
      </div>
      <div style={{ margin: "0 0 16px", maxWidth: 360 }}>
        <TextInput type="search" renderLabel="Search discussions" value={q} onChange={(_e, v) => setQ(v)} />
      </div>
      {shown.length ? GROUPS.map(([name, pick]) => {
        const rows = shown.filter(pick);
        return rows.length ? (
          <section key={name} aria-label={name} style={{ margin: "0 0 24px" }}>
            <Heading level="h3" as="h2" margin="0 0 x-small">{name}</Heading>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, border: "1px solid var(--border)", borderRadius: 4 }}>
              {rows.map((d, i) => (
                <li key={d.id} style={{ display: "flex", gap: 12, justifyContent: "space-between", padding: "12px 16px", borderTop: i ? "1px solid var(--border)" : undefined }}>
                  <div style={{ minWidth: 0 }}>
                    <Link href={`/courses/${data.sectionId}/discussions/${d.id}`} style={{ color: "var(--brand)", fontWeight: 700 }}>{d.title}</Link>
                    {(d.state === "unpublished" || d.state === "scheduled") && <Pill color="info" margin="0 0 0 x-small">{d.state === "scheduled" ? "Scheduled" : "Not published"}</Pill>}
                    <div><Text size="small" color="secondary">{d.author} · last post {fmtDateTime(d.lastAt)}</Text></div>
                    {d.graded && <div><Text size="small">{d.points} pts{d.dueAt ? ` · Due ${fmtDateTime(d.dueAt)}` : ""}</Text></div>}
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                    {d.unread > 0 && <Pill color="info">{d.unread} unread</Pill>}
                    <Pill>{d.posts} {d.posts === 1 ? "post" : "posts"}</Pill>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null;
      }) : <EmptyState title={q ? "No matches" : "No discussions yet"} message={q ? "Try another word." : data.isStaff ? "Start one to get the class talking." : "Nothing has been posted for this course."} />}
    </>
  );
}
