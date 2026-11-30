"use client";

import Link from "next/link";
import { EmptyState, Heading, Pill, Text } from "./ui";
import LinkButton from "./LinkButton";
import { fmtDateTime } from "@/lib/format";
import type { loadQuizzes } from "@/data/quizzes";

type Data = Awaited<ReturnType<typeof loadQuizzes>>;

const KIND = { classic: "Classic Quiz", new: "New Quiz" };

// The quizzes list. Staff also see how many students have handed in; a student sees their own kept score.
export default function QuizzesView({ data }: { data: Data }) {
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 16px", gap: 12 }}>
        <Heading level="h1">Quizzes</Heading>
        {data.isStaff && (
          <div style={{ display: "flex", gap: 8 }}>
            <LinkButton href={`/courses/${data.sectionId}/quizzes/new?kind=classic`}>+ Quiz</LinkButton>
            <LinkButton href={`/courses/${data.sectionId}/quizzes/new?kind=new`}>+ New Quiz</LinkButton>
          </div>
        )}
      </div>
      {data.items.length ? (
        <ul aria-label="Quizzes" style={{ listStyle: "none", margin: 0, padding: 0, border: "1px solid var(--border)", borderRadius: 4 }}>
          {data.items.map((q, i) => (
            <li key={q.id} style={{ display: "flex", gap: 12, justifyContent: "space-between", padding: "12px 16px", borderTop: i ? "1px solid var(--border)" : undefined }}>
              <div style={{ minWidth: 0 }}>
                <Link href={`/courses/${data.sectionId}/quizzes/${q.id}`} style={{ color: "var(--brand)", fontWeight: 700 }}>{q.title}</Link>
                {!q.published && <Pill color="info" margin="0 0 0 x-small">Not published</Pill>}
                {q.state === "closed" && <Pill margin="0 0 0 x-small">Closed</Pill>}
                {q.state === "not_open" && <Pill margin="0 0 0 x-small">Not open yet</Pill>}
                <div>
                  <Text size="small" color="secondary">
                    {KIND[q.kind]} · {q.quizType === "survey" || q.quizType === "graded_survey" ? "Survey" : `${q.points} pts`} · {q.questions} {q.questions === 1 ? "question" : "questions"}
                    {q.timeLimitMin ? ` · ${q.timeLimitMin} min` : ""}{q.dueAt ? ` · Due ${fmtDateTime(q.dueAt)}` : ""}
                  </Text>
                </div>
              </div>
              <Text size="small">{data.isStaff ? `${q.submitted} submitted` : q.kept != null ? `Score: ${q.kept} / ${q.points}` : q.used ? "Handed in" : ""}</Text>
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No quizzes yet" message={data.isStaff ? "Add a quiz to get started." : "Nothing has been posted for this course."} />}
    </>
  );
}
