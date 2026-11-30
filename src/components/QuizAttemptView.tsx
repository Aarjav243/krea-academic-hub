"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Button, Heading, Text, TextInput, useToast } from "./ui";
import { gradeAttemptAction } from "@/actions/quizzes";
import { fmtDateTime } from "@/lib/format";
import type { loadAttempt } from "@/data/quizzes";
import { cleanHtml } from "@/lib/sanitize";

type Data = Awaited<ReturnType<typeof loadAttempt>>;

// One attempt: the answers, the marks and (when allowed) the answer key. Staff with grade rights can change marks and add Fudge Points.
export default function QuizAttemptView({ data }: { data: Data }) {
  const router = useRouter();
  const toast = useToast();
  const [marks, setMarks] = useState<Record<number, string>>(() => Object.fromEntries(data.rows.map((r) => [r.id, r.mark == null ? "" : String(r.mark)])));
  const [fudge, setFudge] = useState(String(data.fudge));
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const base = `/courses/${data.sectionId}/quizzes/${data.quizId}`;
  const edit = data.canGrade && data.finished && data.graded;
  const numbers = data.rows.map((r) => r.type === "text_only" ? 0 : 1).reduce<number[]>((all, v) => [...all, (all.at(-1) ?? 0) + v], []); // running question number; text-only blocks do not count

  const save = async () => {
    // Only marks that were changed are sent, so the other questions keep being marked by the computer.
    const typed: Record<string, number> = {};
    for (const r of data.rows) {
      const v = marks[r.id].trim(), was = r.mark == null ? "" : String(r.mark);
      if (v === was) continue;
      if (v === "" || isNaN(Number(v))) return setError("Marks must be numbers.");
      typed[r.id] = Number(v);
    }
    const f = Number(fudge);
    if (fudge.trim() === "" || isNaN(f)) return setError("Fudge Points must be a number.");
    const res = await gradeAttemptAction(data.sectionId, data.attemptId, typed, f, reason);
    if (res.error) return setError(res.error);
    setError(""); toast("Grade saved."); router.refresh();
  };

  return (
    <div style={{ display: "grid", gap: 16, maxWidth: 820 }}>
      <div><Link href={data.isStaff ? `${base}/edit` : base} style={{ color: "var(--brand)" }}>{data.isStaff ? "Back to the quiz editor" : "Back to the quiz"}</Link></div>
      <Heading level="h1">{data.title}: attempt {data.attempt}</Heading>
      <Text as="p">
        {data.isStaff ? `${data.student} · ` : ""}{data.finished ? `Handed in ${fmtDateTime(data.finishedAt!)}` : "Not handed in yet"}
        {data.graded && data.score != null ? ` · Score ${data.score} / ${data.points}` : ""}{data.fudge ? ` (includes ${data.fudge} Fudge Points)` : ""}
      </Text>
      {!data.showKey && !data.isStaff && <Alert variant="info" margin="0">The correct answers are hidden for now.</Alert>}
      <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 12 }} aria-label="Answers">
        {data.rows.map((r, at) => {
          const num = r.type === "text_only" ? 0 : numbers[at];
          return (
            <li key={r.id} style={{ border: "1px solid var(--border)", borderRadius: 4, padding: 16, display: "grid", gap: 8 }}>
              <Text weight="bold">{num ? `Question ${num}` : "Note"} <Text color="secondary" weight="normal">· {r.typeName}{num ? ` · ${r.points} ${r.points === 1 ? "pt" : "pts"}` : ""}</Text></Text>
              <div dangerouslySetInnerHTML={{ __html: cleanHtml(r.promptHtml) }} />
              {num > 0 && (
                <>
                  <div><Text weight="bold">Answer given: </Text>{r.answer}</div>
                  {r.key != null && <div><Text weight="bold">Answer key: </Text>{r.key}</div>}
                  {data.graded && (edit ? (
                    <TextInput layout="inline" width="6rem" renderLabel={`Mark for question ${num}`} value={marks[r.id]} onChange={(_e, v) => setMarks((m) => ({ ...m, [r.id]: v }))} />
                  ) : (
                    <Text>{r.mark == null ? "Waiting for the teacher to mark" : `Mark: ${r.mark} / ${r.points}`}</Text>
                  ))}
                </>
              )}
            </li>
          );
        })}
      </ol>
      {edit && (
        <div style={{ display: "grid", gap: 8, maxWidth: 420 }}>
          <TextInput layout="stacked" renderLabel="Fudge Points (added to the score, can be negative)" value={fudge} onChange={(_e, v) => setFudge(v)} />
          <TextInput layout="stacked" renderLabel="Reason (kept in the change history)" value={reason} onChange={(_e, v) => setReason(v)} />
          {error && <Text color="danger" as="p" role="alert">{error}</Text>}
          <div><Button color="primary" onClick={save}>Save Grade</Button></div>
        </div>
      )}
    </div>
  );
}
