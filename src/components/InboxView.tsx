"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { IconArchiveLine, IconEditLine, IconEmailLine, IconExportLine, IconInboxLine, IconPaperclipLine, IconSearchLine, IconStarLine, IconStarSolid } from "@instructure/ui";
import { Button, Heading, Modal, RichTextEditor, SimpleSelect, Text, TextInput, TokenField } from "./ui";
import { Badge, Initials } from "./Badge";
import { archiveAction, deleteConversationAction, markUnreadAction, replyAction, sendMessageAction, starAction } from "@/actions/inbox";
import type { loadInbox } from "@/data/inbox";
import { FOLDERS, type Folder } from "@/lib/inbox";
import { fmtDateTime, fmtShortDate } from "@/lib/format";
import { cleanHtml } from "@/lib/sanitize";

type Data = Awaited<ReturnType<typeof loadInbox>>;
const FOLDER_ICONS: Record<Folder, React.ReactNode> = { inbox: <IconInboxLine />, unread: <IconEmailLine />, starred: <IconStarLine />, sent: <IconExportLine />, archived: <IconArchiveLine /> };

// "A, B, C and 17 more" for a message to a whole class
const who = (names: string[]) => (names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", "));

// The Inbox: folders on the left, search, course filter and the list of conversations in the middle, the open conversation with a reply box on the right.
export default function InboxView({ data }: { data: Data }) {
  const router = useRouter();
  // names can repeat, so a repeated name gets its number after it
  const label = (p: { id: number; name: string }) => (data.people.filter((x) => x.name === p.name).length > 1 ? `${p.name} (#${p.id})` : p.name);
  const idOf = new Map(data.people.map((p) => [label(p), p.id]));

  const [q, setQ] = useState(data.q);
  const first = data.people.find((p) => p.id === data.to); // from the People widget: open the box with this person in "To"
  const [compose, setCompose] = useState(!!first && data.canWrite);
  const [to, setTo] = useState<string[]>(first ? [label(first)] : []);
  const [course, setCourse] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [fresh, setFresh] = useState(0); // changes after a send, so the editors start empty again
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const files = useRef<HTMLInputElement>(null);
  const replyFiles = useRef<HTMLInputElement>(null);

  const go = (p: { folder?: Folder; q?: string; course?: number | null; open?: number | null }) => {
    const f = p.folder ?? data.folder, query = p.q ?? data.q, c = p.course === undefined ? data.course : p.course, o = p.open === undefined ? null : p.open;
    router.push(`/conversations?folder=${f}${query ? `&q=${encodeURIComponent(query)}` : ""}${c != null ? `&course=${c}` : ""}${o != null ? `&open=${o}` : ""}`);
  };

  const send = async () => {
    setBusy(true);
    const form = new FormData();
    form.set("recipients", to.map((t) => idOf.get(t)).join(","));
    form.set("subject", subject);
    form.set("body", body);
    form.set("course", course);
    for (const f of files.current?.files ?? []) form.append("file", f);
    const r = await sendMessageAction(form).finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    setCompose(false); setTo([]); setSubject(""); setBody(""); setCourse(""); setFresh(fresh + 1);
    go({ folder: "sent", open: r.id });
  };
  const sendReply = async () => {
    if (!data.open) return;
    setBusy(true);
    const form = new FormData();
    form.set("body", replyBody);
    for (const f of replyFiles.current?.files ?? []) form.append("file", f);
    const r = await replyAction(data.open.id, form).finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    setReplyBody(""); setFresh(fresh + 1); setError("");
    router.refresh();
  };
  const mark = async (work: Promise<{ error?: string }>) => { const r = await work; if (r.error) setError(r.error); else router.refresh(); };
  // after these the conversation is closed: an open one would be marked read again at once, and a deleted one is gone
  const leave = async (work: Promise<{ error?: string }>) => { const r = await work; if (r.error) setError(r.error); else go({ open: null }); };

  const o = data.open;
  const fileInput = "text-sm text-muted file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-solid file:border-line file:bg-card file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-ink hover:file:bg-soft";
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold text-ink">Inbox</h1>
      <div className="k-card grid overflow-hidden lg:h-[calc(100vh-7.5rem)] lg:min-h-[560px] lg:grid-cols-[220px_340px_minmax(0,1fr)]">
        <aside aria-label="Folders" className="grid content-start gap-4 border-b border-line bg-soft p-4 lg:border-b-0 lg:border-r">
          {data.canWrite && <button type="button" className="k-btn k-btn-primary w-full py-2" onClick={() => { setError(""); setCompose(true); }}><span aria-hidden><IconEditLine /></span>Compose</button>}
          <nav aria-label="Inbox folders" className="grid gap-0.5">
            {FOLDERS.map((f) => {
              const on = f.id === data.folder;
              return (
                <button key={f.id} type="button" onClick={() => go({ folder: f.id, open: null })} aria-current={on ? "page" : undefined}
                  className={`k-focus flex items-center gap-3 rounded-md px-3 py-2 text-left text-sm ${on ? "bg-brand-soft font-bold text-brand" : "font-medium text-ink hover:bg-card"}`}>
                  <span aria-hidden className={on ? "text-brand" : "text-muted"}>{FOLDER_ICONS[f.id]}</span>
                  {f.label}
                  {f.id === "unread" && data.unread ? <span className="ml-auto rounded-full bg-brand px-2 text-xs font-bold text-white">{data.unread}</span> : null}
                </button>
              );
            })}
          </nav>
        </aside>

        <section aria-label="Conversations" className="flex min-h-0 min-w-0 flex-col border-b border-line lg:border-b-0 lg:border-r">
          <div className="grid gap-2 border-b border-line p-3">
            <form role="search" onSubmit={(e) => { e.preventDefault(); go({ q, open: null }); }} className="relative">
              <label htmlFor="inbox-search" className="sr-only">Search</label>
              <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"><IconSearchLine /></span>
              <input id="inbox-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search messages"
                className="k-focus w-full rounded-lg border border-line bg-soft py-2 pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:bg-card" />
            </form>
            <select aria-label="Course" value={data.course == null ? "all" : String(data.course)} onChange={(e) => go({ course: e.target.value === "all" ? null : Number(e.target.value), open: null })}
              className="k-focus w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-ink">
              <option value="all">All courses</option>
              {data.courses.map((c) => <option key={c.sectionId} value={String(c.sectionId)}>{c.code}</option>)}
            </select>
          </div>
          {!data.canWrite && <p className="p-4 text-sm text-muted">Student View: the Inbox is empty here, and you cannot send messages.</p>}
          {data.canWrite && !data.threads.length && <p className="p-6 text-center text-sm text-muted">Nothing here.</p>}
          <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
            {data.threads.map((t) => {
              const on = t.id === o?.id;
              return (
                <li key={t.id} className={on ? "bg-brand-soft" : undefined}>
                  <button type="button" onClick={() => go({ open: t.id })} aria-current={on ? "true" : undefined}
                    className={`k-focus relative flex w-full gap-3 px-4 py-3 text-left ${on ? "" : "hover:bg-soft"}`}>
                    {on && <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-brand" />}
                    <Initials name={t.people[0] ?? "You"} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        {t.unread && <><span className="sr-only">Unread: </span><span aria-hidden className="h-2 w-2 shrink-0 self-center rounded-full bg-brand" /></>}
                        <span className={`truncate text-sm ${t.unread ? "font-bold text-ink" : "font-medium text-ink"}`}>{who(t.people) || "Just you"}{t.count > 1 ? ` (${t.count})` : ""}</span>
                        <span className="ml-auto shrink-0 text-xs text-muted">{fmtShortDate(t.lastAt)}</span>
                      </span>
                      <span className={`block truncate text-sm ${t.unread ? "font-bold text-ink" : "text-ink"}`}>{t.subject}</span>
                      <span className="block truncate text-xs text-muted">{t.snippet}</span>
                      {(t.course || t.starred) && (
                        <span className="mt-1.5 flex items-center gap-2">
                          {t.course && <Badge>{t.course}</Badge>}
                          {t.starred && <span className="text-amber-500"><span className="sr-only">Starred</span><span aria-hidden><IconStarSolid size="x-small" /></span></span>}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-label="Conversation" className="flex min-h-0 min-w-0 flex-col">
          {o ? (
            <>
              <div className="flex flex-wrap items-start gap-3 border-b border-line px-6 py-4">
                <div className="mr-auto min-w-0">
                  <h2 className="text-xl font-bold text-ink">{o.subject}</h2>
                  <p className="text-sm text-muted">With {who(o.people) || "yourself"}{o.course ? ` · ${o.course}` : ""}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" className="k-btn" onClick={() => mark(starAction(o.id, !o.starred))}>
                    <span aria-hidden className={o.starred ? "text-amber-500" : ""}>{o.starred ? <IconStarSolid /> : <IconStarLine />}</span>{o.starred ? "Unstar" : "Star"}
                  </button>
                  <button type="button" className="k-btn" onClick={() => leave(markUnreadAction(o.id))}>Mark as unread</button>
                  <button type="button" className="k-btn" onClick={() => window.confirm("Delete this conversation? It disappears for you only.") && leave(deleteConversationAction(o.id))}>Delete</button>
                  <button type="button" className="k-btn" onClick={() => mark(archiveAction(o.id, !o.archived))}>
                    <span aria-hidden>{o.archived ? <IconInboxLine /> : <IconArchiveLine />}</span>{o.archived ? "Move to Inbox" : "Archive"}
                  </button>
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                <div className="grid gap-4 px-6 py-5">
                  {o.messages.map((m) => (
                    <article key={m.id} className={`rounded-xl border p-4 ${m.mine ? "border-transparent bg-brand-soft" : "border-line bg-card"}`}>
                      <header className="mb-2 flex items-center gap-3">
                        <Initials name={m.mine ? "You" : m.author} size={32} />
                        <p className="text-sm font-bold text-ink">{m.mine ? "You" : m.author} <span className="font-normal text-muted">· {fmtDateTime(m.createdAt)}</span></p>
                      </header>
                      <div className="rich-text text-sm text-ink" dangerouslySetInnerHTML={{ __html: cleanHtml(m.body) }} />
                      {!!m.files.length && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {m.files.map((f) => <a key={f.id} href={`/files/${f.id}`} className="inline-flex items-center gap-1.5 rounded-md border border-line bg-card px-2.5 py-1 text-xs font-semibold text-brand hover:bg-soft"><span aria-hidden><IconPaperclipLine size="x-small" /></span>{f.name}</a>)}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
                {data.canWrite && (
                  <div key={fresh} className="grid gap-3 border-t border-line bg-soft px-6 py-4">
                    <RichTextEditor label="Reply" value={replyBody} onChange={setReplyBody} />
                    <div className="flex flex-wrap items-center gap-3">
                      <input ref={replyFiles} type="file" multiple aria-label="Attach files to the reply" className={`mr-auto ${fileInput}`} />
                      <button type="button" className="k-btn k-btn-primary" onClick={sendReply} disabled={busy}>Send reply</button>
                    </div>
                    {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="grid flex-1 place-items-center p-10 text-center">
              <div>
                <span aria-hidden className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-soft text-2xl text-muted"><IconEmailLine /></span>
                <p className="text-sm text-muted">Choose a conversation.</p>
              </div>
            </div>
          )}
        </section>
      </div>

      <Modal open={compose} onDismiss={() => setCompose(false)} label="New message" size="medium">
        <Modal.Header><Heading level="h2">New message</Heading></Modal.Header>
        <Modal.Body>
          <div key={fresh} style={{ display: "grid", gap: 12 }}>
            <TokenField label="To" options={data.people.map(label)} value={to} onChange={setTo} />
            <SimpleSelect renderLabel="Course (optional)" value={course || "none"} onChange={(_e, d) => setCourse(d.value === "none" ? "" : String(d.value))}>
              <SimpleSelect.Option id="none" value="none">No course</SimpleSelect.Option>
              {data.courses.map((c) => <SimpleSelect.Option key={c.sectionId} id={`m${c.sectionId}`} value={String(c.sectionId)}>{c.code}</SimpleSelect.Option>)}
            </SimpleSelect>
            <TextInput renderLabel="Subject" value={subject} onChange={(_e, v) => setSubject(v)} />
            <RichTextEditor label="Message" value={body} onChange={setBody} />
            <input ref={files} type="file" multiple aria-label="Attach files" className={fileInput} />
            {error && <Text color="danger" as="p" role="alert">{error}</Text>}
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={() => setCompose(false)} margin="0 x-small 0 0">Cancel</Button>
          <Button color="primary" onClick={send} interaction={busy ? "disabled" : "enabled"}>Send</Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}
