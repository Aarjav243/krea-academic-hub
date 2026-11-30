"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar, Button, Heading, Pill, RichTextEditor, Text, useToast } from "./ui";
import LinkButton from "./LinkButton";
import { addReplyAction, deleteAnnouncementAction, deleteReplyAction } from "@/actions/announcements";
import { fmtDateTime } from "@/lib/format";
import type { loadAnnouncement } from "@/data/announcements";
import { cleanHtml } from "@/lib/sanitize";

type Data = Awaited<ReturnType<typeof loadAnnouncement>>;

// One announcement, its replies, and a reply box when comments are on.
export default function AnnouncementView({ data }: { data: Data }) {
  const router = useRouter();
  const toast = useToast();
  const [reply, setReply] = useState("");
  const [editorKey, setEditorKey] = useState(0);
  const [error, setError] = useState("");
  const back = `/courses/${data.sectionId}/announcements`;

  const send = async () => {
    const r = await addReplyAction(data.sectionId, data.id, reply);
    if (r.error) return setError(r.error);
    setError(""); setReply(""); setEditorKey(editorKey + 1);
    toast("Reply posted.");
    router.refresh();
  };
  const dropReply = async (id: number) => {
    const r = await deleteReplyAction(data.sectionId, id);
    if (r.error) return toast(r.error, "error");
    toast("Reply deleted.");
    router.refresh();
  };
  const remove = async () => {
    if (!confirm(`Delete "${data.title}" and its replies?`)) return;
    const r = await deleteAnnouncementAction(data.sectionId, data.id);
    if (r.error) return toast(r.error, "error");
    router.push(back);
  };

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 8px", gap: 12 }}>
        <Heading level="h1">{data.title}</Heading>
        {data.isStaff && (
          <div style={{ display: "flex", gap: 8 }}>
            <LinkButton href={`${back}/${data.id}/edit`}>Edit</LinkButton>
            <Button onClick={remove}>Delete</Button>
          </div>
        )}
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", margin: "0 0 16px" }}>
        <Avatar name={data.author} size="x-small" />
        <Text size="small" color="secondary">{data.author} · {data.state === "scheduled" ? "Posts" : "Posted"} {fmtDateTime(data.postAt)}{data.availableUntil ? ` · Available until ${fmtDateTime(data.availableUntil)}` : ""}</Text>
        {data.state !== "live" && <Pill color="info">{data.state === "scheduled" ? "Scheduled" : "Closed"}</Pill>}
      </div>
      <div className="rich-text" dangerouslySetInnerHTML={{ __html: cleanHtml(data.bodyHtml) }} />

      <section aria-label="Replies" style={{ marginTop: 24, borderTop: "1px solid var(--border)", paddingTop: 16 }}>
        <Heading level="h3" as="h2" margin="0 0 small">{data.replies.length} {data.replies.length === 1 ? "reply" : "replies"}</Heading>
        {data.replies.map((r) => (
          <div key={r.id} style={{ display: "flex", gap: 12, margin: "0 0 16px" }}>
            <Avatar name={r.author} size="small" />
            <div style={{ flex: 1 }}>
              <Text weight="bold">{r.author}</Text> <Text size="small" color="secondary">{fmtDateTime(r.createdAt)}</Text>
              <div className="rich-text" dangerouslySetInnerHTML={{ __html: cleanHtml(r.bodyHtml) }} />
            </div>
            {(data.isStaff || r.mine) && <Button size="small" onClick={() => dropReply(r.id)} aria-label={`Delete reply by ${r.author}`}>Delete</Button>}
          </div>
        ))}
        {data.canReply ? (
          <div>
            <RichTextEditor key={editorKey} label="Reply" value={reply} onChange={setReply} />
            {error && <Text color="danger" as="p" role="alert">{error}</Text>}
            <div style={{ marginTop: 8 }}><Button color="primary" onClick={send}>Post Reply</Button></div>
          </div>
        ) : <Text color="secondary">{data.preview ? "Student View is a preview. Replies are off here." : data.commentsOn ? "Only members of this course can reply." : "Comments are turned off for this announcement."}</Text>}
      </section>
    </>
  );
}
