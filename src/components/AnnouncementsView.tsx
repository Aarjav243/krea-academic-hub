"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Avatar, Button, EmptyState, Heading, Pill, Text, TextInput, useToast } from "./ui";
import LinkButton from "./LinkButton";
import { markAllReadAction } from "@/actions/announcements";
import { matchesSearch, plainText } from "@/lib/announcements";
import { fmtDateTime } from "@/lib/format";
import type { loadAnnouncements } from "@/data/announcements";

type Data = Awaited<ReturnType<typeof loadAnnouncements>>;

const STATE_PILL = { scheduled: "Scheduled", closed: "Closed" } as const;

// The Canvas announcements list: a search box, Mark All as Read, then one row per announcement with an unread dot, an avatar and a reply pill.
export default function AnnouncementsView({ data }: { data: Data }) {
  const router = useRouter();
  const toast = useToast();
  const [q, setQ] = useState("");
  const shown = data.items.filter((a) => matchesSearch(a, q));

  const markAll = async () => {
    const r = await markAllReadAction(data.sectionId);
    if (r.error) return toast(r.error, "error");
    toast("All announcements marked as read.");
    router.refresh();
  };

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", margin: "0 0 16px", gap: 12 }}>
        <Heading level="h1">Announcements</Heading>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <Button onClick={markAll} interaction={data.unread ? "enabled" : "disabled"}>Mark All as Read</Button>
          {data.isStaff && <LinkButton href={`/courses/${data.sectionId}/announcements/new`}>+ Announcement</LinkButton>}
        </div>
      </div>
      <div style={{ margin: "0 0 16px", maxWidth: 360 }}>
        <TextInput type="search" renderLabel="Search announcements" value={q} onChange={(_e, v) => setQ(v)} />
      </div>
      {shown.length ? (
        <ul aria-label="Announcements" style={{ listStyle: "none", margin: 0, padding: 0, border: "1px solid var(--border)", borderRadius: 4 }}>
          {shown.map((a, i) => (
            <li key={a.id} style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "12px 16px", borderTop: i ? "1px solid var(--border)" : undefined }}>
              <span role="img" aria-label={a.unread && a.state === "live" ? "Unread" : "Read"} style={{ width: 10, height: 10, borderRadius: 5, marginTop: 14, flexShrink: 0, background: a.unread && a.state === "live" ? "#2B5A9A" : "transparent" }} />
              <Avatar name={a.author} size="small" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <Link href={`/courses/${data.sectionId}/announcements/${a.id}`} style={{ color: "var(--brand)", fontWeight: a.unread ? 700 : 400 }}>{a.title}</Link>
                {a.state !== "live" && <Pill color="info" margin="0 0 0 x-small">{STATE_PILL[a.state]}</Pill>}
                <div><Text size="small" color="secondary">{a.author} · {a.state === "scheduled" ? "Posts" : "Posted"} {fmtDateTime(a.postAt)}</Text></div>
                <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><Text size="small">{plainText(a.bodyHtml)}</Text></div>
              </div>
              {a.replies > 0 && <Pill>{a.replies} {a.replies === 1 ? "reply" : "replies"}</Pill>}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={q ? "No matches" : "No announcements yet"} message={q ? "Try another word." : data.isStaff ? "Post one to tell the class something." : "Nothing has been posted for this course."} />
      )}
    </>
  );
}
