"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Heading, Table, Text, TextInput, useToast } from "./ui";
import LinkButton from "./LinkButton";
import { setQuizPublishedAction, startAttemptAction } from "@/actions/quizzes";
import { fmtDateTime } from "@/lib/format";
import type { loadQuiz } from "@/data/quizzes";
import { cleanHtml } from "@/lib/sanitize";

type Data = Awaited<ReturnType<typeof loadQuiz>>;

// A quiz's front page. Students see the rules, their attempts and a Take button; staff get shortcuts to edit and preview.
export default function QuizView({ data }: { data: Data }) {
  const router = useRouter();
  const toast = useToast();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const base = `/courses/${data.sectionId}/quizzes/${data.id}`;
  const m = data.mine;
  const survey = data.quizType === "survey" || data.quizType === "graded_survey";

  const start = async () => {
    const r = await startAttemptAction(data.sectionId, data.id, code);
    if (r.error) return setError(r.error);
    router.push(`${base}/take`);
  };

  const rules: [string, string][] = [
    ["Questions", String(data.questions)],
    ["Points", survey ? "Survey" : String(data.points)],
    ["Time Limit", data.timeLimitMin ? `${data.timeLimitMin} minutes` : "None"],
    ["Allowed Attempts", data.allowedAttempts ? String(data.allowedAttempts) : "Unlimited"],
    ["Due", data.dueAt ? fmtDateTime(data.dueAt) : "No due date"],
    ...(data.availableFrom ? [["Available from", fmtDateTime(data.availableFrom)] as [string, string]] : []),
    ...(data.availableUntil ? [["Until", fmtDateTime(data.availableUntil)] as [string, string]] : []),
  ];

  return (
    <div style={{ display: "grid", gap: 16, maxWidth: 820 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <Heading level="h1">{data.title}</Heading>
        {data.isStaff && (
          <div style={{ display: "flex", gap: 8 }}>
            <LinkButton href={`${base}/edit`}>Edit</LinkButton>
            <LinkButton href={`${base}/preview`}>Preview</LinkButton>
            {data.assignmentId && <LinkButton href={`/courses/${data.sectionId}/gradebook/speed_grader?assignment=${data.assignmentId}`}>SpeedGrader</LinkButton>}
            <Button onClick={async () => { const r = await setQuizPublishedAction(data.sectionId, data.id, !data.published); if (r.error) toast(r.error, "error"); else { toast(data.published ? "Quiz unpublished." : "Quiz published."); router.refresh(); } }}>
              {data.published ? "Unpublish" : "Publish"}
            </Button>
          </div>
        )}
      </div>
      {data.bodyHtml && <div dangerouslySetInnerHTML={{ __html: cleanHtml(data.bodyHtml) }} />}
      <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "4px 16px", margin: 0 }}>
        {rules.map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt style={{ fontWeight: 700 }}>{k}</dt><dd style={{ margin: 0 }}>{v}</dd></div>)}
      </dl>

      {m && (
        <>
          {m.blocked ? <Text color="secondary" as="p">{m.blocked}</Text> : (
            <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
              {data.needsCode && !m.hasOpen && <TextInput layout="stacked" renderLabel="Access Code" width="14rem" value={code} onChange={(_e, v) => setCode(v)} />}
              <Button color="primary" onClick={start}>{m.hasOpen ? "Resume Quiz" : m.attempts.length ? "Take the Quiz Again" : "Take the Quiz"}</Button>
            </div>
          )}
          {error && <Text color="danger" as="p" role="alert">{error}</Text>}
          {m.kept != null && <Text weight="bold">Kept score: {m.kept} / {data.points}</Text>}
          {m.attemptsLeft != null && <Text size="small" color="secondary" as="p">Attempts left: {m.attemptsLeft}</Text>}
          {m.attempts.length > 0 && (
            <Table caption="Your attempts">
              <Table.Head><Table.Row><Table.ColHeader id="a">Attempt</Table.ColHeader><Table.ColHeader id="f">Handed in</Table.ColHeader><Table.ColHeader id="s">Score</Table.ColHeader></Table.Row></Table.Head>
              <Table.Body>
                {m.attempts.map((a) => (
                  <Table.Row key={a.id}>
                    <Table.Cell><Link href={`${base}/attempts/${a.id}`} style={{ color: "var(--brand)" }}>Attempt {a.attempt}</Link></Table.Cell>
                    <Table.Cell>{fmtDateTime(a.finishedAt)}</Table.Cell>
                    <Table.Cell>{survey ? "Submitted" : a.score != null ? `${a.score} / ${data.points}` : "Not graded"}</Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </>
      )}
    </div>
  );
}
