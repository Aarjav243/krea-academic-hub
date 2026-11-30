"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Heading, Pill, ScreenReaderContent, SimpleSelect, Tabs, Text, TextInput, useToast } from "./ui";
import BanksTray from "./BanksTray";
import LinkButton from "./LinkButton";
import QuestionForm from "./QuestionForm";
import QuizOptions from "./QuizOptions";
import { deleteQuestionAction, deleteQuizAction, moveQuestionAction, regradeAction, saveAccommodationAction, setQuizPublishedAction } from "@/actions/quizzes";
import { CLASSIC_TYPES, NEW_TYPES, TYPE_NAME, type Q } from "@/lib/quizzes";
import type { loadQuizEditor } from "@/data/quizzes";

type Data = Awaited<ReturnType<typeof loadQuizEditor>>;
type Item = Q & { label: string };
const cell: React.CSSProperties = { padding: "6px 8px", borderBottom: "1px solid var(--border)", textAlign: "left", verticalAlign: "top" };
const th = (t: string) => <th style={{ ...cell, background: "var(--head)" }}>{t}</th>;

// Quiz editor for both kinds. Classic: Options, Questions, Results, Moderate. New Quizzes: Build, Settings, Reports, Moderate, Exports.
export default function QuizEditor({ data }: { data: Data }) {
  const router = useRouter();
  const toast = useToast();
  const neu = data.kind === "new";
  const base = `/courses/${data.sectionId}/quizzes`;
  const tabs = neu ? [["build", "Build"], ["settings", "Settings"], ["reports", "Reports"], ["moderate", "Moderate"], ["exports", "Exports"]] : [["options", "Options"], ["questions", "Questions"], ["results", "Results"], ["moderate", "Moderate"]];
  const [tab, setTab] = useState(tabs[neu ? 0 : 1][0]);
  const [banks, setBanks] = useState(false);

  const act = async (work: () => Promise<{ error?: string }>, done: string, after?: () => void) => {
    const r = await work();
    if (r.error) return toast(r.error, "error");
    toast(done);
    if (after) after(); else router.refresh();
  };

  const body = (id: string) => {
    if (id === "options" || id === "settings") return <QuizOptions sectionId={data.sectionId} id={data.id} kind={data.kind} hasGrades={data.hasGrades} value={data.value} embedded />;
    if (id === "questions" || id === "build") return <Questions data={data} onBanks={() => setBanks(true)} />;
    if (id === "results" || id === "reports") return <Results data={data} act={act} />;
    if (id === "moderate") return <Moderate data={data} act={act} />;
    return (
      <div>
        <Text as="p">Download every finished attempt, with the answer given to each question, as a CSV file.</Text>
        {data.canGrade ? <a href={`${base}/${data.id}/export`} style={{ color: "var(--brand)", fontWeight: 700 }}>Download results (CSV)</a> : <Text color="secondary">You do not have access to quiz results.</Text>}
      </div>
    );
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", margin: "0 0 12px" }}>
        <div>
          <Heading level="h1">{data.title}</Heading>
          <Pill color={data.published ? "success" : "info"}>{data.published ? "Published" : "Not published"}</Pill>{" "}
          <Text size="small" color="secondary">{neu ? "New Quizzes" : "Classic Quizzes"} · {data.points} pts · {data.questions.length} {data.questions.length === 1 ? "question" : "questions"}</Text>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <LinkButton href={`${base}/${data.id}`}>Back to quiz</LinkButton>
          <LinkButton href={`${base}/${data.id}/preview`}>Preview</LinkButton>
          {data.assignmentId && <LinkButton href={`/courses/${data.sectionId}/gradebook/speed_grader?assignment=${data.assignmentId}`}>SpeedGrader</LinkButton>}
          <Button onClick={() => act(() => setQuizPublishedAction(data.sectionId, data.id, !data.published), data.published ? "Quiz unpublished." : "Quiz published.")}>{data.published ? "Unpublish" : "Publish"}</Button>
          <Button onClick={() => window.confirm("Delete this quiz?") && act(() => deleteQuizAction(data.sectionId, data.id), "Quiz deleted.", () => router.push(base))}>Delete</Button>
        </div>
      </div>

      <Tabs onRequestTabChange={(_e, d) => setTab(String(d.id))}>
        {tabs.map(([id, title]) => <Tabs.Panel key={id} id={id} renderTitle={title} isSelected={tab === id} padding="medium 0 0">{tab === id ? body(id) : null}</Tabs.Panel>)}
      </Tabs>
      <BanksTray data={data} open={banks} onDismiss={() => setBanks(false)} />
    </div>
  );
}

type Act = (work: () => Promise<{ error?: string }>, done: string, after?: () => void) => Promise<void>;

function Questions({ data, onBanks }: { data: Data; onBanks: () => void }) {
  const router = useRouter();
  const neu = data.kind === "new";
  const types = neu ? NEW_TYPES : CLASSIC_TYPES;
  const [type, setType] = useState("multiple_choice");
  const [edit, setEdit] = useState<{ type: string; q: Item | null } | null>(null);
  const toast = useToast();
  const run = async (work: () => Promise<{ error?: string }>) => { const r = await work(); if (r.error) toast(r.error, "error"); else router.refresh(); };

  if (edit) {
    return <QuestionForm key={edit.q?.id ?? "new"} sectionId={data.sectionId} quizId={data.id} type={edit.type} initial={edit.q} banks={data.banks.map((b) => ({ id: b.id, title: b.title }))} onClose={(saved) => { setEdit(null); if (saved) router.refresh(); }} />;
  }
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
        <SimpleSelect renderLabel="Question type" value={type} onChange={(_e, d) => setType(String(d.value))}>
          {types.map((t) => <SimpleSelect.Option key={t} id={`t-${t}`} value={t}>{TYPE_NAME[t]}</SimpleSelect.Option>)}
        </SimpleSelect>
        <Button color="primary" onClick={() => setEdit({ type, q: null })}>{neu ? "Add Question" : "+ New Question"}</Button>
        <Button onClick={() => setEdit({ type: "group", q: null })}>{neu ? "Add from Item Bank" : "+ New Question Group"}</Button>
        <Button onClick={onBanks}>{neu ? "Item Banks" : "Question Banks"}</Button>
      </div>
      {data.hasAttempts && <Text size="small" color="secondary">Students have taken this quiz, so questions can be edited but not deleted.</Text>}
      {data.questions.length ? (
        <ol aria-label="Questions" style={{ margin: 0, padding: 0, listStyle: "none", border: "1px solid var(--border)", borderRadius: 4 }}>
          {data.questions.map((q, i) => (
            <li key={q.id} style={{ display: "flex", gap: 12, justifyContent: "space-between", padding: "10px 12px", borderTop: i ? "1px solid var(--border)" : undefined }}>
              <div style={{ minWidth: 0 }}>
                <Text size="small" color="secondary">{i + 1}. {TYPE_NAME[q.type]} · {q.type === "text_only" ? "no points" : `${q.points} ${q.points === 1 ? "pt" : "pts"}`}</Text>
                <div>{q.label}</div>
              </div>
              <div style={{ display: "flex", gap: 4, flexShrink: 0, alignItems: "flex-start" }}>
                <Button size="small" onClick={() => setEdit({ type: q.type, q })}>Edit<ScreenReaderContent> question {i + 1}</ScreenReaderContent></Button>
                <Button size="small" interaction={i ? "enabled" : "disabled"} onClick={() => run(() => moveQuestionAction(data.sectionId, q.id, -1))}>Up<ScreenReaderContent> question {i + 1}</ScreenReaderContent></Button>
                <Button size="small" interaction={i < data.questions.length - 1 ? "enabled" : "disabled"} onClick={() => run(() => moveQuestionAction(data.sectionId, q.id, 1))}>Down<ScreenReaderContent> question {i + 1}</ScreenReaderContent></Button>
                <Button size="small" onClick={() => window.confirm("Delete this question?") && run(() => deleteQuestionAction(data.sectionId, q.id))}>Delete<ScreenReaderContent> question {i + 1}</ScreenReaderContent></Button>
              </div>
            </li>
          ))}
        </ol>
      ) : <Text color="secondary">No questions yet. Pick a type and add the first one.</Text>}
    </div>
  );
}

function Results({ data, act }: { data: Data; act: Act }) {
  const s = data.summary;
  const base = `/courses/${data.sectionId}/quizzes/${data.id}`;
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Text as="p">{s.attempts} finished {s.attempts === 1 ? "attempt" : "attempts"} by {s.students} {s.students === 1 ? "student" : "students"}{s.mean != null ? ` · average ${s.mean} · highest ${s.high} · lowest ${s.low} (out of ${data.points})` : ""}</Text>
      <table style={{ borderCollapse: "collapse", width: "100%" }} aria-label="Quiz results">
        <thead><tr>{th("Student")}{th("Score kept")}{th("Attempts")}</tr></thead>
        <tbody>
          {data.students.map((st) => (
            <tr key={st.id}>
              <td style={cell}>{st.name}</td>
              <td style={cell}>{st.kept ?? (st.attempts.length ? "needs marking" : "—")}</td>
              <td style={cell}>{st.attempts.length ? st.attempts.map((a) => <span key={a.id} style={{ marginRight: 12 }}><Link href={`${base}/attempts/${a.id}`} style={{ color: "var(--brand)" }}>Attempt {a.attempt}</Link> ({a.score ?? "needs marking"})</span>) : <Text color="secondary">Not taken</Text>}{st.open && <Pill margin="0 0 0 x-small">in progress</Pill>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data.stats.length > 0 && (
        <>
          <Heading level="h3" as="h2">Question statistics</Heading>
          <table style={{ borderCollapse: "collapse", width: "100%" }} aria-label="Question statistics">
            <thead><tr>{th("Question")}{th("Answered")}{th("Average")}{data.canGrade ? th("Regrade") : null}</tr></thead>
            <tbody>
              {data.stats.map((q) => (
                <tr key={q.id}>
                  <td style={cell}>{q.label} <Text size="small" color="secondary">({q.typeName})</Text></td>
                  <td style={cell}>{q.answered}</td>
                  <td style={cell}>{q.avgPct}%</td>
                  {data.canGrade && (
                    <td style={cell}>
                      <Button size="small" onClick={() => window.confirm("Give every student full points for this question?") && act(() => regradeAction(data.sectionId, data.id, q.id, "full_credit"), "Everyone now has full credit for this question.")}>Full credit<ScreenReaderContent> for {q.label}</ScreenReaderContent></Button>{" "}
                      <Button size="small" onClick={() => act(() => regradeAction(data.sectionId, data.id, q.id, "rescore"), "Scored again by the answer key.")}>Score again<ScreenReaderContent> for {q.label}</ScreenReaderContent></Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

function Moderate({ data, act }: { data: Data; act: Act }) {
  const [vals, setVals] = useState<Record<number, { a: string; t: string }>>({});
  const get = (id: number, st: Data["students"][number]) => vals[id] ?? { a: String(st.extraAttempts), t: String(st.extraTimeMin) };
  if (!data.canGrade) return <Text color="secondary">You do not have access to moderate this quiz.</Text>;
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <Text as="p">Give a student more attempts or more time. This only changes this quiz, for that student.</Text>
      <table style={{ borderCollapse: "collapse", width: "100%" }} aria-label="Moderate quiz">
        <thead><tr>{th("Student")}{th("Attempts used")}{th("Extra attempts")}{th("Extra minutes")}{th("")}</tr></thead>
        <tbody>
          {data.students.map((st) => {
            const v = get(st.id, st);
            return (
              <tr key={st.id}>
                <td style={cell}>{st.name}</td>
                <td style={cell}>{st.attempts.length + (st.open ? 1 : 0)}</td>
                <td style={cell}><TextInput width="6rem" renderLabel={<ScreenReaderContent>Extra attempts for {st.name}</ScreenReaderContent>} value={v.a} onChange={(_e, x) => setVals({ ...vals, [st.id]: { ...v, a: x } })} /></td>
                <td style={cell}><TextInput width="6rem" renderLabel={<ScreenReaderContent>Extra minutes for {st.name}</ScreenReaderContent>} value={v.t} onChange={(_e, x) => setVals({ ...vals, [st.id]: { ...v, t: x } })} /></td>
                <td style={cell}><Button size="small" onClick={() => act(() => saveAccommodationAction(data.sectionId, data.id, st.id, Number(v.a), Number(v.t)), `Saved for ${st.name}.`)}>Save<ScreenReaderContent> for {st.name}</ScreenReaderContent></Button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!data.students.length && <Text color="secondary">No students are enrolled.</Text>}
    </div>
  );
}
