"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Heading, Pill, RichTextEditor, SimpleSelect, Tabs, Text, TextInput } from "./ui";
import Confetti from "./Confetti";
import LinkButton from "./LinkButton";
import RubricTable from "./RubricTable";
import { submitWorkAction } from "@/actions/assignments";
import { fmtDateTime } from "@/lib/format";
import type { loadAssignment } from "@/data/assignments";
import { cleanHtml } from "@/lib/sanitize";

type Data = Awaited<ReturnType<typeof loadAssignment>>;
const TYPE_NAME: Record<string, string> = { file: "a file upload", text: "a text entry", url: "a website URL", none: "nothing (your teacher gives the mark)" };

// Teachers see the assignment with an Edit button. A student sees it with their own dates, Start Assignment / New Attempt,
// the attempt they picked, and the feedback panel (score and comments).
export default function AssignmentDetail({ data }: { data: Data }) {
  const router = useRouter();
  const [composing, setComposing] = useState(false);
  const [confetti, setConfetti] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [tab, setTab] = useState(data.types[0]);
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [driveId, setDriveId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const mine = data.mine;

  const header = (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "space-between", alignItems: "center", margin: "0 0 8px" }}>
        <Heading level="h1">{data.title}</Heading>
        {data.canEdit && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <LinkButton href={`/courses/${data.sectionId}/gradebook/speed_grader?assignment=${data.id}`}>SpeedGrader</LinkButton>
            <LinkButton href={data.discussionId ? `/courses/${data.sectionId}/discussions/${data.discussionId}/edit` : data.quizId ? `/courses/${data.sectionId}/quizzes/${data.quizId}/edit` : `/courses/${data.sectionId}/assignments/${data.id}/edit`}>Edit</LinkButton>
          </div>
        )}
      </div>
      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", margin: "0 0 16px" }}>
        <Text><b>Due</b> {data.dueAt ? fmtDateTime(data.dueAt) : "no due date"}</Text>
        <Text><b>Points</b> {data.points}</Text>
        <Text><b>Submitting</b> {data.types.map((t) => TYPE_NAME[t] ?? t).join(", ")}</Text>
        <Text><b>Attempts</b> {data.allowedAttempts ?? "unlimited"}</Text>
        {data.availableUntil && <Text><b>Until</b> {fmtDateTime(data.availableUntil)}</Text>}
        {data.canEdit && <Pill color={data.published ? "success" : "info"}>{data.published ? "Published" : "Unpublished"}</Pill>}
      </div>
      <div dangerouslySetInnerHTML={{ __html: cleanHtml(data.bodyHtml) }} style={{ margin: "0 0 24px" }} />
      {data.discussionId && <p><a href={`/courses/${data.sectionId}/discussions/${data.discussionId}`}>This is a graded discussion. Go to the discussion.</a></p>}
      {data.quizId && <p><a href={`/courses/${data.sectionId}/quizzes/${data.quizId}`}>This is a quiz. Go to the quiz.</a></p>}
      {data.rubric && (
        <section aria-label="Rubric" style={{ margin: "0 0 24px" }}>
          <Heading level="h2" margin="0 0 small">Rubric</Heading>
          <RubricTable title={data.rubric.title} criteria={data.rubric.criteria} scores={mine?.assessment?.scores} comments={mine?.assessment?.comments} />
        </section>
      )}
    </>
  );
  if (!mine) return header;

  const shown = mine.attempts.find((a) => a.attempt === (picked ?? mine.attempts.length)) ?? null;

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("text", text);
    fd.set("url", url);
    if (tab === "drive") { fd.delete("file"); fd.set("driveFileId", driveId); }
    setBusy(true);
    const r = await submitWorkAction(data.id, fd).finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    setError(""); setComposing(false); setPicked(null); setText(""); setUrl(""); setDriveId("");
    setConfetti(true);
    setTimeout(() => setConfetti(false), 4500);
    router.refresh();
  };

  return (
    <>
      {header}
      {confetti && <Confetti />}
      {confetti && <Alert variant="success" margin="0 0 16px">Submitted! Your work was handed in.</Alert>}
      <div style={{ display: "flex", gap: 24, alignItems: "flex-start", flexWrap: "wrap" }}>
        <section aria-label="Your submission" style={{ flex: 2, minWidth: 320 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 12px" }}>
            <Heading level="h2">Submission</Heading>
            <div>
              {mine.status.late && <Pill color="warning" margin="0 x-small 0 0">Late</Pill>}
              <Pill color={mine.status.state === "missing" ? "danger" : mine.status.state === "due" || mine.status.state === "locked" ? "info" : "success"}>
                {{ locked: "Not open yet", due: "Not submitted", missing: "Missing", submitted: "Submitted", graded: "Graded", excused: "Excused" }[mine.status.state]}
              </Pill>
            </div>
          </div>

          {data.types[0] === "none" ? (
            <Text as="p">Nothing to hand in. Your teacher types your mark.</Text>
          ) : data.discussionId ? (
            <Text as="p">{mine.attempts.length ? "You have posted in this graded discussion." : "You have not posted yet."} <a href={`/courses/${data.sectionId}/discussions/${data.discussionId}`}>Go to the discussion</a>.</Text>
          ) : composing ? (
            <form onSubmit={submit} aria-label="Submit assignment">
              <Tabs onRequestTabChange={(_e, d) => setTab(String(d.id))}>
                {data.types.includes("file") && <Tabs.Panel id="file" renderTitle="File Upload" isSelected={tab === "file"}><input type="file" name="file" aria-label="Choose a file" /></Tabs.Panel>}
                {data.types.includes("file") && (
                  <Tabs.Panel id="drive" renderTitle="Google Drive" isSelected={tab === "drive"}>
                    <SimpleSelect renderLabel="Google Drive file" placeholder="Pick a file" value={driveId} onChange={(_e, d) => setDriveId(String(d.value))}>
                      {mine.drive.map((f) => <SimpleSelect.Option key={f.id} id={`d${f.id}`} value={String(f.id)}>{f.name}</SimpleSelect.Option>)}
                    </SimpleSelect>
                    <Text as="p" size="small" color="secondary">Demo, not real Google.</Text>
                  </Tabs.Panel>
                )}
                {data.types.includes("text") && <Tabs.Panel id="text" renderTitle="Text Entry" isSelected={tab === "text"}><RichTextEditor label="Your answer" value={text} onChange={setText} /></Tabs.Panel>}
                {data.types.includes("url") && <Tabs.Panel id="url" renderTitle="Website URL" isSelected={tab === "url"}><TextInput layout="stacked" renderLabel="Website URL" placeholder="https://" value={url} onChange={(_e, v) => setUrl(v)} /></Tabs.Panel>}
              </Tabs>
              {error && <Text color="danger" as="p" role="alert">{error}</Text>}
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <Button onClick={() => { setComposing(false); setError(""); }}>Cancel</Button>
                <Button type="submit" color="primary" interaction={busy ? "disabled" : "enabled"}>Submit Assignment</Button>
              </div>
            </form>
          ) : shown ? (
            <>
              {mine.attempts.length > 1 && (
                <SimpleSelect renderLabel="Attempt" value={String(shown.attempt)} onChange={(_e, d) => setPicked(Number(d.value))}>
                  {mine.attempts.map((a) => <SimpleSelect.Option key={a.attempt} id={`a${a.attempt}`} value={String(a.attempt)}>{`Attempt ${a.attempt}`}</SimpleSelect.Option>)}
                </SimpleSelect>
              )}
              <div style={{ border: "1px solid var(--border)", borderRadius: 4, padding: 16, margin: "12px 0" }}>
                <Text size="small" color="secondary" as="p">Submitted {fmtDateTime(shown.at)}</Text>
                {shown.bodyText && <div dangerouslySetInnerHTML={{ __html: cleanHtml(shown.bodyText) }} />}
                {shown.url && <p><a href={shown.url} target="_blank" rel="noreferrer">{shown.url}</a></p>}
                {shown.file && <p><a href={`/files/${shown.file.id}`} target="_blank" rel="noreferrer">{shown.file.name}</a></p>}
                {shown.driveFile && <p>Google Drive: {shown.driveFile}</p>}
                {shown.similarityPct != null && <Pill color={shown.similarityPct > 15 ? "warning" : "success"}>Similarity {shown.similarityPct}%</Pill>}
              </div>
              {mine.blocked ? <Text color="secondary" as="p">{mine.blocked}</Text> : <Button onClick={() => setComposing(true)}>New Attempt</Button>}
            </>
          ) : mine.blocked ? (
            <Alert variant="info">{mine.blocked}</Alert>
          ) : (
            <Button color="primary" onClick={() => setComposing(true)}>Start Assignment</Button>
          )}
        </section>

        <aside aria-label="Feedback" style={{ flex: 1, minWidth: 240, border: "1px solid var(--border)", borderRadius: 4, padding: 16 }}>
          <Heading level="h2" margin="0 0 small">Feedback</Heading>
          <Text as="p" size="large" weight="bold">{mine.score != null ? `${mine.score} / ${data.points}` : `– / ${data.points}`}</Text>
          {mine.score != null && data.displayGradeAs === "percentage" && data.points > 0 && <Text as="p">{Math.round((mine.score / data.points) * 1000) / 10}%</Text>}
          {mine.comments.length ? mine.comments.map((c) => (
            <div key={c.id} style={{ borderTop: "1px solid var(--border)", padding: "8px 0" }}>
              <Text weight="bold" size="small">{c.author}</Text> <Text size="small" color="secondary">{fmtDateTime(c.at)}</Text>
              <Text as="p">{c.body}</Text>
              {c.file && (c.file.mime.startsWith("video/") ? <video src={`/files/${c.file.id}`} controls preload="metadata" aria-label={`Video feedback: ${c.file.name}`} style={{ width: "100%" }} /> : <p><a href={`/files/${c.file.id}`} target="_blank" rel="noreferrer">{c.file.name}</a></p>)}
            </div>
          )) : <Text color="secondary">No comments yet.</Text>}
        </aside>
      </div>
    </>
  );
}
