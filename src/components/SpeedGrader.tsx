"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Checkbox, Heading, Pill, ScreenReaderContent, SimpleSelect, Text, TextArea, TextInput, useToast } from "./ui";
import PdfPreview from "./PdfPreview";
import { addCommentAction, saveGradeAction } from "@/actions/grading";
import { gradeAttemptAction, regradeAction } from "@/actions/quizzes";
import { saveRubricAssessmentAction } from "@/actions/rubrics";
import { fmtDateTime } from "@/lib/format";
import { gradeFromRubric, rubricPoints } from "@/lib/rubrics";
import type { loadSpeedGrader } from "@/data/speedgrader";
import { cleanHtml } from "@/lib/sanitize";

type Data = Awaited<ReturnType<typeof loadSpeedGrader>>;
type Student = Data["students"][number];
type Selected = NonNullable<Data["selected"]>;
const STATE_NAME = { graded: "Graded", submitted: "Submitted", none: "Not submitted" };
const EMOJI = [["👍", "thumbs up"], ["👏", "clapping"], ["🎉", "party"], ["✅", "check"], ["💡", "idea"], ["❓", "question"]];
const box = { border: "1px solid var(--border)", borderRadius: 4, padding: 16 };

// Canvas SpeedGrader: pick a student (or step with Previous / Next), see their work on the left, grade and comment on the right.
export default function SpeedGrader({ data }: { data: Data }) {
  const router = useRouter();
  const [sort, setSort] = useState("name");
  const [hide, setHide] = useState(false);
  const { assignment: a, students, selected } = data;
  const number = new Map(students.map((s, i) => [s.id, i + 1]));
  const name = (s: Student) => (hide && !a.anonymous ? `Student ${number.get(s.id)}` : s.label);
  const rank = { submitted: 0, none: 1, graded: 2 };
  const list = [...students].sort((x, y) =>
    sort === "date" ? (y.submittedAt?.getTime() ?? 0) - (x.submittedAt?.getTime() ?? 0) : sort === "status" ? rank[x.state as keyof typeof rank] - rank[y.state as keyof typeof rank] : 0);
  const at = selected ? list.findIndex((s) => s.id === selected.id) : -1;
  const go = (id: number) => router.push(`/courses/${data.sectionId}/gradebook/speed_grader?assignment=${a.id}&student=${id}`);

  return (
    <>
      <Heading level="h1" margin="0 0 x-small">{a.title}</Heading>
      <Text as="p" color="secondary">SpeedGrader · {a.points} points possible{a.anonymous ? " · anonymous grading is on" : ""}</Text>
      {!selected ? (
        <Alert variant="info">There are no students in this course yet.</Alert>
      ) : (
        <>
          <div role="group" aria-label="Choose a student" style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap", margin: "12px 0 16px" }}>
            <Button onClick={() => go(list[at - 1].id)} interaction={at > 0 ? "enabled" : "disabled"}>Previous</Button>
            <div style={{ minWidth: 280 }}>
              <SimpleSelect renderLabel="Student" value={String(selected.id)} onChange={(_e, d) => go(Number(d.value))}>
                {list.map((s) => <SimpleSelect.Option key={s.id} id={`s${s.id}`} value={String(s.id)}>{`${name(s)}${!hide && s.rollNo ? ` (${s.rollNo})` : ""} - ${STATE_NAME[s.state as keyof typeof STATE_NAME]}`}</SimpleSelect.Option>)}
              </SimpleSelect>
            </div>
            <Button onClick={() => go(list[at + 1].id)} interaction={at < list.length - 1 ? "enabled" : "disabled"}>Next</Button>
            <Text color="secondary">{at + 1} of {list.length}</Text>
            <div style={{ marginLeft: "auto", display: "flex", gap: 16, alignItems: "flex-end" }}>
              <SimpleSelect renderLabel="Sort by" value={sort} onChange={(_e, d) => setSort(String(d.value))}>
                <SimpleSelect.Option id="sort-name" value="name">Student name</SimpleSelect.Option>
                <SimpleSelect.Option id="sort-date" value="date">Submission date</SimpleSelect.Option>
                <SimpleSelect.Option id="sort-status" value="status">Needs grading first</SimpleSelect.Option>
              </SimpleSelect>
              {!a.anonymous && <Checkbox label="Hide student names" checked={hide} onChange={(e) => setHide(e.target.checked)} />}
            </div>
          </div>
          <Work key={selected.id} studio={data.studio} sectionId={data.sectionId} assignmentId={a.id} points={a.points} who={name(selected)} s={selected} rubric={data.rubric} discussionId={data.discussionId} quiz={data.quiz} />
        </>
      )}
    </>
  );
}

function Work({ studio, sectionId, assignmentId, points, who, s, rubric, discussionId, quiz }: { studio: Data["studio"]; sectionId: number; assignmentId: number; points: number; who: string; s: Selected; rubric: Data["rubric"]; discussionId: number | null; quiz: Data["quiz"] }) {
  const router = useRouter();
  const toast = useToast();
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(s.score == null ? "" : String(s.score));
  const [reason, setReason] = useState("");
  const [gradeError, setGradeError] = useState("");
  const [comment, setComment] = useState("");
  const [commentError, setCommentError] = useState("");
  const [studioId, setStudioId] = useState("");
  const [busy, setBusy] = useState(false);
  const [commenting, setCommenting] = useState(false); // its own flag, so a slow comment does not lock the grade button
  const shown = s.attempts.find((x) => x.attempt === (picked ?? s.attempts.length)) ?? null;
  const changing = s.score != null && score.trim() !== "" && Number(score) !== s.score;

  const saveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!score.trim() || !Number.isFinite(Number(score))) return setGradeError("Type a score first.");
    setBusy(true);
    const r = await saveGradeAction(sectionId, assignmentId, s.id, Number(score), reason).finally(() => setBusy(false));
    if (r.error) return setGradeError(r.error);
    setGradeError(""); setReason("");
    toast(r.saved ? "Grade saved." : "That score was already saved.");
    router.refresh();
  };

  const sendComment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    fd.set("body", comment);
    if (studioId) fd.set("studioId", studioId);
    setCommenting(true);
    const r = await addCommentAction(sectionId, assignmentId, s.id, fd).finally(() => setCommenting(false));
    if (r.error) return setCommentError(r.error);
    setCommentError(""); setComment(""); setStudioId(""); form.reset();
    toast("Comment added.");
    router.refresh();
  };

  return (
    <div style={{ display: "flex", gap: 24, alignItems: "flex-start", flexWrap: "wrap" }}>
      <section aria-label={`Work of ${who}`} style={{ flex: 2, minWidth: 320 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 12px" }}>
          <Heading level="h2">{who}</Heading>
          <Pill color={s.state === "graded" ? "success" : s.state === "submitted" ? "info" : "alert"}>{STATE_NAME[s.state as keyof typeof STATE_NAME]}</Pill>
        </div>
        {shown ? (
          <>
            {s.attempts.length > 1 && (
              <SimpleSelect renderLabel="Attempt" value={String(shown.attempt)} onChange={(_e, d) => setPicked(Number(d.value))}>
                {s.attempts.map((x) => <SimpleSelect.Option key={x.attempt} id={`a${x.attempt}`} value={String(x.attempt)}>{`Attempt ${x.attempt}`}</SimpleSelect.Option>)}
              </SimpleSelect>
            )}
            <div style={{ ...box, margin: "12px 0" }}>
              <Text size="small" color="secondary" as="p">Submitted {fmtDateTime(shown.at)}</Text>
              {shown.bodyText && <div dangerouslySetInnerHTML={{ __html: cleanHtml(shown.bodyText) }} />}
              {shown.url && <p><a href={shown.url} target="_blank" rel="noreferrer">{shown.url}</a></p>}
              {shown.file && <FilePreview file={shown.file} />}
              {shown.driveFile && <p>Google Drive: {shown.driveFile}</p>}
              {shown.similarityPct != null && <Pill color={shown.similarityPct > 15 ? "warning" : "success"}>Similarity {shown.similarityPct}%</Pill>}
            </div>
          </>
        ) : (
          <Alert variant="info">{who} has not handed in anything.</Alert>
        )}
        {discussionId && <p><a href={`/courses/${sectionId}/discussions/${discussionId}`}>Open the discussion to read all posts</a></p>}
      </section>

      <aside aria-label="Grading" style={{ flex: 1, minWidth: 280, display: "grid", gap: 16 }}>
        <form onSubmit={saveGrade} aria-label="Grade" style={box}>
          <Heading level="h3" margin="0 0 small">Grade</Heading>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 8 }}>
            <div style={{ width: 110 }}><TextInput renderLabel="Score" value={score} onChange={(_e, v) => setScore(v)} /></div>
            <Text>/ {points}</Text>
          </div>
          {changing && <div style={{ marginTop: 8 }}><TextInput renderLabel="Reason for the change" value={reason} onChange={(_e, v) => setReason(v)} /></div>}
          {gradeError && <Text color="danger" as="p" role="alert">{gradeError}</Text>}
          <div style={{ marginTop: 12 }}><Button type="submit" color="primary" interaction={busy ? "disabled" : "enabled"}>Save grade</Button></div>
        </form>

        {quiz && <QuizCard sectionId={sectionId} quiz={quiz} attempts={s.quizAttempts} />}

        {rubric && <RubricCard sectionId={sectionId} assignmentId={assignmentId} studentId={s.id} points={points} rubric={rubric} assessment={s.assessment} hasGrade={s.score != null} onScore={(v) => setScore(String(v))} />}

        <section aria-label="Comments" style={box}>
          <Heading level="h3" margin="0 0 small">Comments</Heading>
          {s.comments.length ? s.comments.map((c) => (
            <div key={c.id} style={{ borderTop: "1px solid var(--border)", padding: "8px 0" }}>
              <Text weight="bold" size="small">{c.author}</Text> <Text size="small" color="secondary">{fmtDateTime(c.at)}</Text>
              <Text as="p">{c.body}</Text>
              {c.file && (c.file.mime.startsWith("video/") ? <video src={`/files/${c.file.id}`} controls preload="metadata" aria-label={`Video: ${c.file.name}`} style={{ width: "100%" }} /> : <p><a href={`/files/${c.file.id}`} target="_blank" rel="noreferrer">{c.file.name}</a></p>)}
            </div>
          )) : <Text color="secondary" as="p">No comments yet.</Text>}
          <form onSubmit={sendComment} aria-label="Add a comment">
            <TextArea label="Add a comment" value={comment} onChange={(e) => setComment(e.target.value)} height="5rem" />
            <div style={{ display: "flex", gap: 4, margin: "8px 0" }}>
              {EMOJI.map(([e, label]) => <Button key={label} size="small" onClick={() => setComment((c) => c + e)} aria-label={`Add ${label} emoji`}>{e}</Button>)}
            </div>
            <input type="file" name="file" aria-label="Attach a file to the comment" />
            {studio.length > 0 && (
              <SimpleSelect renderLabel="Or add a Studio video" placeholder="None" value={studioId} onChange={(_e, d) => setStudioId(String(d.value))}>
                {studio.map((m) => <SimpleSelect.Option key={m.id} id={`st${m.id}`} value={String(m.id)}>{m.title}</SimpleSelect.Option>)}
              </SimpleSelect>
            )}
            {commentError && <Text color="danger" as="p" role="alert">{commentError}</Text>}
            <div style={{ marginTop: 12 }}><Button type="submit" interaction={commenting ? "disabled" : "enabled"}>Submit comment</Button></div>
          </form>
        </section>

        <section aria-label="Grade history" style={box}>
          <Heading level="h3" margin="0 0 small">Grade history</Heading>
          {s.history.length ? s.history.map((h) => (
            <div key={h.id} style={{ borderTop: "1px solid var(--border)", padding: "8px 0" }}>
              <Text as="p" weight="bold">{h.old == null ? `Graded ${h.new}` : `${h.old} → ${h.new}`} / {points}</Text>
              <Text as="p" size="small" color="secondary">{h.by}, {fmtDateTime(h.at)}</Text>
              {h.reason && <Text as="p" size="small">Reason: {h.reason}</Text>}
            </div>
          )) : <Text color="secondary">No grade has been given yet.</Text>}
        </section>
      </aside>
    </div>
  );
}

// A quiz's work is its attempts: Fudge Points per attempt, and Regrade for a question that was marked wrong.
function QuizCard({ sectionId, quiz, attempts }: { sectionId: number; quiz: NonNullable<Data["quiz"]>; attempts: Selected["quizAttempts"] }) {
  const router = useRouter();
  const toast = useToast();
  const [fudge, setFudge] = useState<Record<number, string>>(() => Object.fromEntries(attempts.map((a) => [a.id, String(a.fudge)])));
  const [question, setQuestion] = useState(String(quiz.questions[0]?.id ?? ""));
  const [mode, setMode] = useState("full_credit");
  const [error, setError] = useState("");
  const base = `/courses/${sectionId}/quizzes/${quiz.id}`;

  const done = (r: { error?: string }, message: string) => { if (r.error) return setError(r.error); setError(""); toast(message); router.refresh(); };

  return (
    <section aria-label="Quiz" style={box}>
      <Heading level="h3" margin="0 0 small">Quiz attempts</Heading>
      {attempts.length ? attempts.map((a) => (
        <div key={a.id} style={{ borderTop: "1px solid var(--border)", padding: "8px 0" }}>
          <a href={`${base}/attempts/${a.id}`}>Attempt {a.attempt}</a> <Text color="secondary">· score {a.score ?? "not graded"} · {fmtDateTime(a.at)}</Text>
          <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
            <div style={{ width: 120 }}><TextInput size="small" renderLabel={`Fudge Points for attempt ${a.attempt}`} value={fudge[a.id] ?? "0"} onChange={(_e, v) => setFudge({ ...fudge, [a.id]: v })} /></div>
            <Button size="small" onClick={async () => { const f = Number(fudge[a.id]); if (!fudge[a.id]?.trim() || !Number.isFinite(f)) return setError("Fudge Points must be a number."); done(await gradeAttemptAction(sectionId, a.id, {}, f, "Fudge Points from SpeedGrader"), "Fudge Points saved."); }}>Save Fudge Points<ScreenReaderContent> for attempt {a.attempt}</ScreenReaderContent></Button>
          </div>
        </div>
      )) : <Text color="secondary" as="p">No finished attempts from this student.</Text>}
      {quiz.questions.length > 0 && (
        <div style={{ borderTop: "1px solid var(--border)", paddingTop: 8, display: "grid", gap: 8 }}>
          <Text weight="bold">Regrade a question (all students)</Text>
          <SimpleSelect renderLabel="Question to regrade" value={question} onChange={(_e, d) => setQuestion(String(d.value))}>
            {quiz.questions.map((q) => <SimpleSelect.Option key={q.id} id={`rq${q.id}`} value={String(q.id)}>{q.label}</SimpleSelect.Option>)}
          </SimpleSelect>
          <SimpleSelect renderLabel="Regrade as" value={mode} onChange={(_e, d) => setMode(String(d.value))}>
            <SimpleSelect.Option id="rm-full" value="full_credit">Give full credit to everyone</SimpleSelect.Option>
            <SimpleSelect.Option id="rm-score" value="rescore">Score again with the current key</SimpleSelect.Option>
          </SimpleSelect>
          <div><Button onClick={async () => { if (mode === "full_credit" && !window.confirm("Give every student full credit for this question? This changes everyone's score.")) return; done(await regradeAction(sectionId, quiz.id, Number(question), mode as "full_credit" | "rescore"), "Regraded."); }}>Regrade</Button></div>
        </div>
      )}
      {error && <Text color="danger" as="p" role="alert">{error}</Text>}
    </section>
  );
}

// The grader picks one rating per criterion (and may add a note). If the rubric sets the grade, saving also saves the score.
function RubricCard({ sectionId, assignmentId, studentId, points, rubric, assessment, hasGrade, onScore }: {
  sectionId: number; assignmentId: number; studentId: number; points: number; rubric: NonNullable<Data["rubric"]>; assessment: Selected["assessment"]; hasGrade: boolean; onScore: (v: number) => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [scores, setScores] = useState<Record<number, number>>(assessment?.scores ?? {});
  const [notes, setNotes] = useState<Record<number, string>>(assessment?.comments ?? {});
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const total = Object.values(scores).reduce((t, v) => t + v, 0);
  const possible = rubricPoints(rubric.criteria);

  const save = async () => {
    setBusy(true);
    const r = await saveRubricAssessmentAction(sectionId, assignmentId, studentId, { scores, comments: notes, reason }).finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    setError(""); setReason("");
    if (rubric.forGrading) onScore(gradeFromRubric(r.total ?? total, possible, points));
    toast("Rubric saved.");
    router.refresh();
  };

  return (
    <section aria-label="Rubric" style={box}>
      <Heading level="h3" margin="0 0 small">Rubric: {rubric.title}</Heading>
      <Text as="p" size="small" color="secondary">{rubric.forGrading ? "The rubric total sets the grade." : "A guide only; the grade is typed above."}</Text>
      {rubric.criteria.map((c) => (
        <div key={c.id} role="group" aria-label={c.description} style={{ borderTop: "1px solid var(--border)", padding: "8px 0" }}>
          <Text weight="bold" as="p">{c.description} <Text color="secondary">({scores[c.id] ?? "–"} / {c.points})</Text></Text>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            {c.ratings.map((r, i) => (
              <Button key={i} size="small" color={scores[c.id] === r.points ? "primary" : "secondary"} aria-pressed={scores[c.id] === r.points}
                onClick={() => setScores({ ...scores, [c.id]: r.points })} aria-label={`${c.description}: ${r.points} points, ${r.description}`}>{`${r.points} ${r.description}`}</Button>
            ))}
          </div>
          <div style={{ marginTop: 4 }}><TextInput renderLabel={`Note for ${c.description}`} size="small" value={notes[c.id] ?? ""} onChange={(_e, v) => setNotes({ ...notes, [c.id]: v })} /></div>
        </div>
      ))}
      <Text as="p" weight="bold">Total: {total} / {possible}</Text>
      {rubric.forGrading && hasGrade && <TextInput renderLabel="Reason, if this changes the score" value={reason} onChange={(_e, v) => setReason(v)} />}
      {error && <Text color="danger" as="p" role="alert">{error}</Text>}
      <div style={{ marginTop: 12 }}><Button color="primary" onClick={save} interaction={busy ? "disabled" : "enabled"}>Save rubric</Button></div>
    </section>
  );
}

// A DocViewer-style box: the file in the browser's own viewer (PDF, text, image) with a toolbar to open or download it.
// ponytail: other file types (Word, PowerPoint) get a download link only; add a real converter if the pitch needs them shown inline.
function FilePreview({ file }: { file: { id: number; name: string; mime: string } }) {
  const url = `/files/${file.id}`;
  return (
    <div style={{ margin: "8px 0" }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", background: "var(--head)", padding: "8px 12px", border: "1px solid var(--border)", borderBottom: 0 }}>
        <Text weight="bold">{file.name}</Text>
        <a href={url} target="_blank" rel="noreferrer">Open in new tab</a>
        <a href={url} download={file.name}>Download</a>
      </div>
      {file.mime === "application/pdf" ? (
        <PdfPreview url={url} />
      ) : file.mime.startsWith("text/") ? (
        <iframe sandbox="" src={url} title={`Preview of ${file.name}`} style={{ width: "100%", height: 560, border: "1px solid var(--border)", background: "#fff" }} />
      ) : file.mime.startsWith("image/") ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={file.name} style={{ maxWidth: "100%", border: "1px solid var(--border)" }} />
      ) : (
        <Text as="p" color="secondary">No preview for this kind of file. Use Download.</Text>
      )}
    </div>
  );
}
