"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Heading, ScreenReaderContent, SimpleSelect, Text, TextInput, Tray, useToast } from "./ui";
import QuestionForm from "./QuestionForm";
import { deleteBankAction, deleteQuestionAction, saveBankAction } from "@/actions/quizzes";
import { CLASSIC_TYPES, NEW_TYPES, TYPE_NAME, type Q } from "@/lib/quizzes";
import type { loadQuizEditor } from "@/data/quizzes";

type Data = Awaited<ReturnType<typeof loadQuizEditor>>;
type Item = Q & { label: string };

// Item Banks (New Quizzes) / Question Banks (Classic): pools of questions that a question group draws from.
export default function BanksTray({ data, open, onDismiss }: { data: Data; open: boolean; onDismiss: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const name = data.kind === "new" ? "Item Banks" : "Question Banks";
  const types = (data.kind === "new" ? NEW_TYPES : CLASSIC_TYPES).filter((t) => !["stimulus", "text_only"].includes(t));
  const [title, setTitle] = useState("");
  const [bankId, setBankId] = useState<number | null>(null);
  const [type, setType] = useState("multiple_choice");
  const [edit, setEdit] = useState<{ type: string; q: Item | null } | null>(null);
  const bank = data.banks.find((b) => b.id === bankId) ?? null;

  const act = async (work: () => Promise<{ error?: string }>, done?: string) => {
    const r = await work();
    if (r.error) { toast(r.error, "error"); return false; }
    if (done) toast(done);
    router.refresh();
    return true;
  };

  return (
    <Tray label={name} open={open} onDismiss={onDismiss} placement="end" size="large" shouldCloseOnDocumentClick>
      <div style={{ padding: 16, display: "grid", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Heading level="h2">{bank ? bank.title : name}</Heading>
          <Button size="small" onClick={onDismiss}>Close<ScreenReaderContent> {name}</ScreenReaderContent></Button>
        </div>

        {edit && bank ? (
          <QuestionForm key={edit.q?.id ?? "new"} sectionId={data.sectionId} bankId={bank.id} type={edit.type} initial={edit.q} banks={[]} onClose={(saved) => { setEdit(null); if (saved) router.refresh(); }} />
        ) : bank ? (
          <>
            <div><Button size="small" onClick={() => setBankId(null)}>All banks</Button></div>
            <ol style={{ margin: 0, paddingLeft: 20 }} aria-label={`Questions in ${bank.title}`}>
              {bank.questions.map((q) => (
                <li key={q.id} style={{ marginBottom: 8 }}>
                  <Text size="small" color="secondary">{TYPE_NAME[q.type]} · {q.points} pts</Text>
                  <div>{q.label}</div>
                  <Button size="small" onClick={() => setEdit({ type: q.type, q })}>Edit<ScreenReaderContent> {q.label}</ScreenReaderContent></Button>{" "}
                  <Button size="small" onClick={() => window.confirm("Delete this question?") && act(() => deleteQuestionAction(data.sectionId, q.id))}>Delete<ScreenReaderContent> {q.label}</ScreenReaderContent></Button>
                </li>
              ))}
            </ol>
            {!bank.questions.length && <Text color="secondary">This bank has no questions yet.</Text>}
            <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
              <SimpleSelect renderLabel="Bank question type" value={type} onChange={(_e, d) => setType(String(d.value))}>
                {types.map((t) => <SimpleSelect.Option key={t} id={`bt-${t}`} value={t}>{TYPE_NAME[t]}</SimpleSelect.Option>)}
              </SimpleSelect>
              <Button onClick={() => setEdit({ type, q: null })}>Add Question to Bank</Button>
            </div>
          </>
        ) : (
          <>
            <ul style={{ margin: 0, padding: 0, listStyle: "none" }} aria-label={name}>
              {data.banks.map((b) => (
                <li key={b.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
                  <span><strong>{b.title}</strong> <Text size="small" color="secondary">({b.questions.length} {b.questions.length === 1 ? "question" : "questions"})</Text></span>
                  <span>
                    <Button size="small" onClick={() => setBankId(b.id)}>Open<ScreenReaderContent> {b.title}</ScreenReaderContent></Button>{" "}
                    <Button size="small" onClick={() => window.confirm(`Delete the bank "${b.title}" and its questions?`) && act(() => deleteBankAction(data.sectionId, b.id))}>Delete<ScreenReaderContent> {b.title}</ScreenReaderContent></Button>
                  </span>
                </li>
              ))}
            </ul>
            {!data.banks.length && <Text color="secondary">No banks yet.</Text>}
            <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
              <TextInput layout="stacked" renderLabel="New bank name" value={title} onChange={(_e, v) => setTitle(v)} />
              <Button color="primary" onClick={() => act(() => saveBankAction(data.sectionId, null, title), "Bank added.").then((ok) => ok && setTitle(""))}>Add Bank</Button>
            </div>
          </>
        )}
      </div>
    </Tray>
  );
}
