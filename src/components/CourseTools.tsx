"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Checkbox, EmptyState, Heading, RichTextEditor, Text, TextInput, useToast } from "./ui";
import { createCollabAction, newChatAction, postChatAction,saveCollabAction, saveNoteAction } from "@/actions/tools";
import { fmtDateTime } from "@/lib/format";
import { cleanHtml } from "@/lib/sanitize";
import type { loadChat, loadCollab, loadCollabs, loadNotebook } from "@/data/tools";

const box = { border: "1px solid var(--border)", borderRadius: 4 } as const;

// 5.1: a list of the shared documents the person is a member of, and a form to start one.
export function CollabsView({ data }: { data: Awaited<ReturnType<typeof loadCollabs>> }) {
  const router = useRouter();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await createCollabAction(data.sectionId, { title, memberIds: picked });
    if (r.error || !r.id) return toast(r.error ?? "Could not save.", "error");
    router.push(`/courses/${data.sectionId}/collaborations/${r.id}`);
  };
  return (
    <>
      <Heading level="h1" margin="0 0 medium">Collaborations</Heading>
      {data.canUse && (
        <form onSubmit={start} aria-label="New collaboration" style={{ display: "grid", gap: 12, maxWidth: 640, margin: "0 0 24px" }}>
          <TextInput renderLabel="Title" value={title} onChange={(_e, v) => setTitle(v)} />
          <fieldset style={{ ...box, padding: 12, maxHeight: 200, overflow: "auto" }}>
            <legend>Invite people from this course</legend>
            {data.people.map((p) => (
              <div key={p.id}><Checkbox label={p.name} checked={picked.includes(p.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, p.id] : picked.filter((x) => x !== p.id))} /></div>
            ))}
          </fieldset>
          <div><Button type="submit" color="primary">Start a new collaboration</Button></div>
        </form>
      )}
      {data.items.length ? (
        <ul aria-label="Collaborations" style={{ listStyle: "none", margin: 0, padding: 0, ...box }}>
          {data.items.map((c, i) => (
            <li key={c.id} style={{ padding: "12px 16px", borderTop: i ? "1px solid var(--border)" : undefined }}>
              <Link href={`/courses/${data.sectionId}/collaborations/${c.id}`}>{c.title}</Link>
              <div><Text size="small" color="secondary">Last edited {fmtDateTime(c.updatedAt)}</Text></div>
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No collaborations yet" message="A collaboration is a document you write together with people from this course." />}
    </>
  );
}

// ponytail: demo of a shared doc: members share one saved copy, no live co-typing.
export function CollabDoc({ data }: { data: Awaited<ReturnType<typeof loadCollab>> }) {
  const toast = useToast();
  const [body, setBody] = useState(cleanHtml(data.body));
  const save = async () => {
    const r = await saveCollabAction(data.sectionId, data.id, body);
    toast(r.error ?? "Saved.", r.error ? "error" : "success");
  };
  return (
    <>
      <Heading level="h1" margin="0 0 x-small">{data.title}</Heading>
      <Text as="p" size="small" color="secondary">Members: {data.members.map((m) => m.name).join(", ")} · Last edited by {data.lastEditor}, {fmtDateTime(data.updatedAt)}</Text>
      <div style={{ maxWidth: 820, margin: "16px 0", display: "grid", gap: 12 }}>
        <RichTextEditor label="Shared document" value={body} onChange={setBody} />
        <div style={{ display: "flex", gap: 8 }}>
          <Button color="primary" onClick={save} interaction={data.canEdit ? "enabled" : "disabled"}>Save</Button>
          <Button as={Link} href={`/courses/${data.sectionId}/collaborations`}>Back to collaborations</Button>
        </div>
      </div>
    </>
  );
}

// 5.2: private notes for this course.
export function NotebookView({ data }: { data: Awaited<ReturnType<typeof loadNotebook>> }) {
  const toast = useToast();
  const [body, setBody] = useState(cleanHtml(data.body));
  const save = async () => {
    const r = await saveNoteAction(data.sectionId, body);
    toast(r.error ?? "Notes saved.", r.error ? "error" : "success");
  };
  return (
    <>
      <Heading level="h1" margin="0 0 x-small">Notebook</Heading>
      <Text as="p" size="small" color="secondary">Your own notes for this course. Only you can read them.</Text>
      {data.canEdit ? (
        <div style={{ maxWidth: 820, margin: "16px 0", display: "grid", gap: 12 }}>
          <RichTextEditor label="My notes" value={body} onChange={setBody} />
          <div><Button color="primary" onClick={save}>Save notes</Button></div>
        </div>
      ) : <EmptyState title="Notes are private" message="A notebook is open only to the person it belongs to, so it is not shown here." />}
    </>
  );
}

// 5.3: the course chat room. Every 5 seconds it asks only for new messages, and not while the tab is hidden (no live connection; ponytail: add a socket only if a real deployment needs it).
export function ChatView({ data }: { data: Awaited<ReturnType<typeof loadChat>> }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [fetched, setFetched] = useState<typeof data.messages>([]);
  const end = useRef<HTMLDivElement>(null);
  const pageLast = data.messages.at(-1)?.id ?? 0;
  const messages = [...data.messages, ...fetched.filter((m) => m.id > pageLast)]; // after sending, the page reloads and already has them
  const lastId = messages.at(-1)?.id ?? 0;
  useEffect(() => {
    const t = setInterval(async () => {
      if (document.hidden) return;
      const fresh = await newChatAction(data.sectionId, lastId).catch(() => []);
      if (fresh.length) setFetched((f) => [...f, ...fresh.filter((m) => m.id > (f.at(-1)?.id ?? 0))]);
    }, 5000);
    return () => clearInterval(t);
  }, [data.sectionId, lastId]);
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [messages.length]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await postChatAction(data.sectionId, text);
    if (r.error) return toast(r.error, "error");
    setText("");
  };
  return (
    <>
      <Heading level="h1" margin="0 0 medium">Chat</Heading>
      <div role="log" aria-label="Chat messages" style={{ ...box, maxWidth: 720, height: 380, overflow: "auto", padding: 12, display: "grid", gap: 8, alignContent: "start" }}>
        {messages.length === 0 && <Text color="secondary">No messages yet.</Text>}
        {messages.map((m) => (
          <div key={m.id} style={{ justifySelf: m.authorId === data.meId ? "end" : "start", maxWidth: "80%", background: m.authorId === data.meId ? "var(--brand-soft)" : "var(--head)", borderRadius: 8, padding: "6px 10px" }}>
            <Text size="x-small" color="secondary">{m.author} · {fmtDateTime(m.createdAt)}</Text>
            <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}><Text>{m.body}</Text></div>
          </div>
        ))}
        <div ref={end} />
      </div>
      {data.canPost && (
        <form onSubmit={send} aria-label="Send a message" style={{ display: "flex", gap: 8, maxWidth: 720, marginTop: 12, alignItems: "flex-end" }}>
          <div style={{ flex: 1 }}><TextInput renderLabel="Message" value={text} onChange={(_e, v) => setText(v)} /></div>
          <Button type="submit" color="primary">Send</Button>
        </form>
      )}
    </>
  );
}
