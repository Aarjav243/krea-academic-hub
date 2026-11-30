"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar, Button, Checkbox, Heading, KebabMenu, Pill, RichTextEditor, SimpleSelect, Text, TextInput, useToast } from "./ui";
import LinkButton from "./LinkButton";
import RubricTable from "./RubricTable";
import {
  deleteDiscussionAction, deleteEntryAction, editEntryAction, postEntryAction, reportEntryAction, setDiscussionFlagsAction, setReadAction, toggleLikeAction, uploadPostFileAction,
} from "@/actions/discussions";
import { buildThreads, countThreads, filterThreads, sortThreads, type Thread } from "@/lib/discussions";
import { plainText } from "@/lib/announcements";
import { fmtDateTime } from "@/lib/format";
import { checkLength } from "@/lib/text-limits";
import type { loadDiscussion } from "@/data/discussions";
import { cleanHtml } from "@/lib/sanitize";

type Data = Awaited<ReturnType<typeof loadDiscussion>>;
type Entry = Data["entries"][number];

// The checks the server makes on a post's text, run first so a rejected post does not leave an uploaded file behind.
function textProblem(text: string, file: File | null) {
  if (!plainText(text) && !file) return "Write something before you post.";
  try { checkLength(null, text); } catch (e) { return (e as Error).message; }
  return null;
}

// Upload the chosen file (if any) and give back its id, or an error text when the upload fails.
async function attach(sectionId: number, file: File | null): Promise<{ fileId: number | null; error?: string }> {
  if (!file) return { fileId: null };
  const form = new FormData();
  form.set("file", file);
  const r = await uploadPostFileAction(sectionId, form);
  return r.error ? { fileId: null, error: r.error } : { fileId: r.fileId ?? null };
}
const FileBox = ({ label, onPick }: { label: string; onPick: (f: File | null) => void }) => (
  <label style={{ display: "block", margin: "8px 0" }}><Text size="small">{label} </Text><input type="file" aria-label={label} onChange={(e) => onPick(e.target.files?.[0] ?? null)} /></label>
);

// One post and, under it, its replies. Everything a person can do to a post sits in its button row.
function Post({ t, data, onChange }: { t: Thread<Entry>; data: Data; onChange: () => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<"none" | "reply" | "edit">("none");
  const [text, setText] = useState("");
  const [anon, setAnon] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const label = t.author ?? "Anonymous";

  const send = async () => {
    const problem = mode === "edit" ? null : textProblem(text, file);
    if (problem) return setError(problem);
    const up = mode === "edit" ? { fileId: null } : await attach(data.sectionId, file);
    if ("error" in up && up.error) return setError(up.error);
    const r = mode === "edit" ? await editEntryAction(data.sectionId, t.id, text) : await postEntryAction(data.sectionId, data.id, { parentId: t.id, bodyHtml: text, anonymous: anon, fileId: up.fileId });
    if (r.error) return setError(r.error);
    setMode("none"); setText(""); setFile(null); setError("");
    onChange();
  };
  const act = async (work: Promise<{ error?: string }>, done: string) => {
    const r = await work;
    if (r.error) return toast(r.error, "error");
    toast(done);
    onChange();
  };
  const report = () => {
    const reason = prompt("Why are you reporting this post?");
    if (reason != null) void act(reportEntryAction(data.sectionId, t.id, reason), "Thanks. Your teacher has been told.");
  };

  return (
    <div style={{ margin: "0 0 12px" }}>
      <div style={{ display: "flex", gap: 12 }}>
        <Avatar name={label} size="small" />
        <div style={{ flex: 1, minWidth: 0 }}>
          {t.deleted ? <Text color="secondary"><em>This post was deleted.</em></Text> : (
            <>
              <Text weight="bold">{label}</Text>
              {t.unread && <Pill color="info" margin="0 0 0 x-small">Unread</Pill>}
              {t.anonymous && <Pill margin="0 0 0 x-small">{t.mine ? "Anonymous to others" : "Anonymous to others (you can see this)"}</Pill>}{" "}
              <Text size="small" color="secondary">{fmtDateTime(t.createdAt)}{t.editedAt ? " · edited" : ""}</Text>
              {mode === "edit" ? null : <div className="rich-text" dangerouslySetInnerHTML={{ __html: cleanHtml(t.bodyHtml) }} />}
              {t.file && <div><Text size="small">Attachment: </Text><a href={`/files/${t.file.id}`} style={{ color: "var(--brand)" }}>{t.file.name}</a></div>}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                {data.allowLiking && (
                  <Button size="small" aria-pressed={t.liked} disabled={data.preview} onClick={() => act(toggleLikeAction(data.sectionId, t.id), t.liked ? "Like removed." : "Liked.")}>
                    {t.liked ? "Unlike" : "Like"} ({t.likes})
                  </Button>
                )}
                {!t.mine && !data.preview && <Button size="small" onClick={() => act(setReadAction(data.sectionId, data.id, [t.id], t.unread), t.unread ? "Marked as read." : "Marked as unread.")}>{t.unread ? "Mark as Read" : "Mark as Unread"}</Button>}
                {data.canPost && <Button size="small" onClick={() => { setMode(mode === "reply" ? "none" : "reply"); setText(""); }}>Reply</Button>}
                {t.mine && !data.preview && data.state === "open" && <Button size="small" onClick={() => { setMode("edit"); setText(t.bodyHtml); }}>Edit</Button>}
                {(t.mine || data.isStaff) && !data.preview && <Button size="small" onClick={() => confirm("Delete this post?") && act(deleteEntryAction(data.sectionId, t.id), "Post deleted.")}>Delete</Button>}
                {!t.mine && !data.isStaff && !data.preview && <Button size="small" onClick={report}>Report</Button>}
              </div>
            </>
          )}
          {mode !== "none" && (
            <div style={{ marginTop: 8 }}>
              <RichTextEditor label={mode === "edit" ? `Edit post by ${label}` : `Reply to ${label}`} value={text} onChange={setText} />
              {mode === "reply" && <FileBox label={`Attach a file to your reply to ${label}`} onPick={setFile} />}
              {mode === "reply" && data.mode === "partial" && !data.isStaff && <Checkbox label="Reply anonymously" checked={anon} onChange={(e) => setAnon(e.target.checked)} />}
              {error && <Text color="danger" as="p" role="alert">{error}</Text>}
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <Button size="small" onClick={() => { setMode("none"); setError(""); setFile(null); }}>Cancel</Button>
                <Button size="small" color="primary" onClick={send}>{mode === "edit" ? "Save" : "Post Reply"}</Button>
              </div>
            </div>
          )}
          {t.replies.length > 0 && (
            <div style={{ marginTop: 12, paddingLeft: 12, borderLeft: "2px solid var(--border)" }}>
              {t.replies.map((r) => <Post key={r.id} t={r} data={data} onChange={onChange} />)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// One discussion: details, graded box, a search / sort bar, the threaded posts and a box for a new top post.
export default function DiscussionView({ data }: { data: Data }) {
  const router = useRouter();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [order, setOrder] = useState<"newest" | "oldest">("oldest");
  const [text, setText] = useState("");
  const [anon, setAnon] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const [error, setError] = useState("");
  const back = `/courses/${data.sectionId}/discussions`;

  const all = useMemo(() => buildThreads(data.entries), [data.entries]);
  const threads = useMemo(() => sortThreads(q ? filterThreads(all, (e) => e.text.toLowerCase().includes(q.toLowerCase())) : all, order), [all, q, order]);

  const refresh = () => router.refresh();
  const flag = async (flags: { pinned?: boolean; closed?: boolean; published?: boolean }, done: string) => {
    const r = await setDiscussionFlagsAction(data.sectionId, data.id, flags);
    if (r.error) return toast(r.error, "error");
    toast(done);
    refresh();
  };
  const act = async (work: Promise<{ error?: string }>, done: string) => {
    const r = await work;
    if (r.error) return toast(r.error, "error");
    toast(done);
    refresh();
  };
  const remove = async () => {
    if (!confirm(`Delete "${data.title}" and all its posts?`)) return;
    const r = await deleteDiscussionAction(data.sectionId, data.id);
    if (r.error) return toast(r.error, "error");
    router.push(back);
  };
  const post = async () => {
    const problem = textProblem(text, file);
    if (problem) return setError(problem);
    const up = await attach(data.sectionId, file);
    if (up.error) return setError(up.error);
    const r = await postEntryAction(data.sectionId, data.id, { parentId: null, bodyHtml: text, anonymous: anon, fileId: up.fileId });
    if (r.error) return setError(r.error);
    setError(""); setText(""); setFile(null); setEditorKey(editorKey + 1);
    toast("Post added.");
    refresh();
  };

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 8px", gap: 12, flexWrap: "wrap" }}>
        <Heading level="h1">{data.title}</Heading>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {data.isStaff && data.graded && <LinkButton href={`/courses/${data.sectionId}/gradebook/speed_grader?assignment=${data.graded.assignmentId}`}>SpeedGrader</LinkButton>}
          <KebabMenu label="Discussion actions" items={[
            ...(data.preview ? [] : [{ label: "Mark All as Read", onSelect: () => act(setReadAction(data.sectionId, data.id, "all", true), "All posts marked as read.") }]),
            ...(data.isStaff ? [
              { label: data.pinned ? "Unpin" : "Pin", onSelect: () => flag({ pinned: !data.pinned }, data.pinned ? "Unpinned." : "Pinned.") },
              { label: data.closed ? "Reopen for Comments" : "Close for Comments", onSelect: () => flag({ closed: !data.closed }, data.closed ? "Reopened for comments." : "Closed for comments.") },
              { label: data.published ? "Unpublish" : "Publish", onSelect: () => flag({ published: !data.published }, data.published ? "Unpublished." : "Published.") },
              { label: "Edit", onSelect: () => router.push(`${back}/${data.id}/edit`) },
              { label: "Delete", onSelect: remove },
            ] : []),
          ]} />
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", margin: "0 0 16px", flexWrap: "wrap" }}>
        <Avatar name={data.author} size="x-small" />
        <Text size="small" color="secondary">{data.author} · {fmtDateTime(data.createdAt)}</Text>
        {data.state === "closed" && <Pill>Closed for comments</Pill>}
        {data.state === "scheduled" && <Pill color="info">Scheduled{data.delayedPostAt ? `: opens ${fmtDateTime(data.delayedPostAt)}` : ""}</Pill>}
        {data.state === "unpublished" && <Pill color="info">Not published</Pill>}
        {data.mode !== "off" && <Pill>{data.mode === "full" ? "Anonymous discussion" : "Anonymous posts allowed"}</Pill>}
      </div>
      <div className="rich-text" dangerouslySetInnerHTML={{ __html: cleanHtml(data.bodyHtml) }} />

      {data.graded && (
        <section aria-label="Grading" style={{ margin: "16px 0", border: "1px solid var(--border)", borderRadius: 4, padding: 12 }}>
          <Text weight="bold">Graded discussion</Text>{" "}
          <Text>{data.graded.points} pts{data.graded.dueAt ? ` · Due ${fmtDateTime(data.graded.dueAt)}` : ""}</Text>
          {!data.isStaff && !data.preview && (
            <div><Text>Your score: {data.graded.score != null ? `${data.graded.score} / ${data.graded.points}` : "not graded yet"}</Text></div>
          )}
          {data.graded.rubric && (
            <div style={{ marginTop: 8 }}>
              <RubricTable title={data.graded.rubric.title} criteria={data.graded.rubric.criteria} scores={data.graded.rubric.scores} comments={data.graded.rubric.comments} />
            </div>
          )}
        </section>
      )}

      <section aria-label="Posts" style={{ marginTop: 24, borderTop: "1px solid var(--border)", paddingTop: 16 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap", margin: "0 0 16px" }}>
          <div style={{ width: 280 }}><TextInput type="search" renderLabel="Search posts" value={q} onChange={(_e, v) => setQ(v)} /></div>
          <SimpleSelect renderLabel="Sort" value={order} onChange={(_e, d) => setOrder(d.value as typeof order)}>
            <SimpleSelect.Option id="o-old" value="oldest">Oldest first</SimpleSelect.Option>
            <SimpleSelect.Option id="o-new" value="newest">Newest first</SimpleSelect.Option>
          </SimpleSelect>
        </div>
        <Heading level="h3" as="h2" margin="0 0 small">{countThreads(all)} {countThreads(all) === 1 ? "post" : "posts"}</Heading>
        {data.withheld && <Text as="p" color="secondary">Post your own reply to see what everyone else wrote.</Text>}
        {threads.map((t) => <Post key={t.id} t={t} data={data} onChange={refresh} />)}
        {q && !threads.length && <Text color="secondary">No posts match.</Text>}

        {data.canPost ? (
          <div style={{ marginTop: 16 }}>
            <RichTextEditor key={editorKey} label="Add a post" value={text} onChange={setText} />
            <FileBox key={`f${editorKey}`} label="Attach a file to your post" onPick={setFile} />
            {data.mode === "partial" && !data.isStaff && <Checkbox label="Post anonymously" checked={anon} onChange={(e) => setAnon(e.target.checked)} />}
            {error && <Text color="danger" as="p" role="alert">{error}</Text>}
            <div style={{ marginTop: 8 }}><Button color="primary" onClick={post}>Post Reply</Button></div>
          </div>
        ) : (
          <Text as="p" color="secondary">{data.preview ? "Student View is a preview. Posting is off here." : data.state === "closed" ? "This discussion is closed for comments." : "Only members of this course can post."}</Text>
        )}
      </section>
    </>
  );
}
