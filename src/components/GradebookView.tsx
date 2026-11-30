"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Checkbox, Heading, Modal, ScreenReaderContent, SimpleSelect, Table, Text, TextInput, useToast } from "./ui";
import LinkButton from "./LinkButton";
import { addParticipationAction, exportGradesAction, importGradesAction, saveGradebookSettingsAction } from "@/actions/gradebook";
import { saveGradeAction } from "@/actions/grading";
import { courseTotal, droppedIndexes, type CellTag } from "@/lib/gradebook";
import { saveTextFile } from "@/lib/download";
import type { loadCourseGrades } from "@/data/gradebook";

type Data = Extract<Awaited<ReturnType<typeof loadCourseGrades>>, { staff: true }>;
type Tag = CellTag | "dropped";

const TAGS: [Tag, string, string][] = [["late", "Late", "#FFF1C2"], ["missing", "Missing", "#FDDCDC"], ["excused", "Excused", "#E3E3F8"], ["ungraded", "Ungraded", "#DDEBF7"], ["resubmitted", "Resubmitted", "#FFE3CC"], ["dropped", "Dropped", "#E4E4E4"]];
const COLOR_KEY = "krea_gradebook_colors";

// The teacher's gradebook (tasks.md 3.8): every student by every published assignment, coloured by status, with filters,
// click-to-grade cells, a weights/colours settings window, and CSV import and export.
export default function GradebookView({ data }: { data: Data }) {
  const router = useRouter();
  const toast = useToast();
  const { sectionId } = data;
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("all");
  const [status, setStatus] = useState("all");
  const [onlyGraded, setOnlyGraded] = useState(true);

  // Status colours are a personal view choice: kept in this browser only.
  const [colors, setColors] = useState<Record<Tag, string>>(() => Object.fromEntries(TAGS.map(([t, , c]) => [t, c])) as Record<Tag, string>);
  useEffect(() => {
    // ponytail: read after mount (a timer keeps the server and browser first paint equal); useSyncExternalStore if colours ever sync across tabs
    const t = setTimeout(() => {
      try { const saved = JSON.parse(localStorage.getItem(COLOR_KEY) ?? "null"); if (saved) setColors((c) => ({ ...c, ...saved })); } catch { /* keep the defaults */ }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const columns = data.assignments.map((a, i) => ({ ...a, i })).filter((a) => group === "all" || String(a.groupId) === group);
  type Cells = Data["rows"][number]["cells"];
  const itemsOf = (cells: Cells) => data.assignments.map((a, i) => ({ points: a.points, groupId: a.groupId, score: cells[i].score, excused: cells[i].excused }));
  const totalOf = (cells: Cells, weighted = data.weighted) => courseTotal(itemsOf(cells), data.groups, weighted, onlyGraded).pct;
  // The colour of each cell: a score the group's "drop lowest" leaves out shows as Dropped, else its own status.
  const tagsOf = (cells: Cells): (Tag | null)[] => {
    const gone = droppedIndexes(itemsOf(cells), data.groups, onlyGraded);
    return cells.map((c, i) => (gone.has(i) ? "dropped" : c.tag));
  };
  const rows = useMemo(
    () => data.rows.filter((r) => (!q.trim() || `${r.name} ${r.rollNo}`.toLowerCase().includes(q.trim().toLowerCase())) && (status === "all" || columns.some((c) => tagsOf(r.cells)[c.i] === status))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tagsOf only reads data and onlyGraded
    [data.rows, q, status, columns, onlyGraded],
  );

  // ── Grade one cell ──
  const [edit, setEdit] = useState<{ studentId: number; ai: number; score: string; reason: string } | null>(null);
  const [error, setError] = useState("");
  const editRow = edit && data.rows.find((r) => r.studentId === edit.studentId);
  const editCell = edit && editRow?.cells[edit.ai];
  const saveCell = async () => {
    if (!edit) return;
    if (edit.score.trim() === "" || !Number.isFinite(Number(edit.score))) return setError("Type a score.");
    const r = await saveGradeAction(sectionId, data.assignments[edit.ai].id, edit.studentId, Number(edit.score), edit.reason);
    if (r.error) return setError(r.error);
    toast(r.saved ? "Grade saved." : "That is already the score.");
    setEdit(null);
    router.refresh();
  };

  // ── Participation column ──
  const [part, setPart] = useState<string | null>(null);
  const addPart = async () => {
    const r = await addParticipationAction(sectionId, Number(part));
    if (r.error) return setError(r.error);
    toast("Participation column added.");
    setPart(null);
    router.refresh();
  };

  // ── Settings ──
  const [settings, setSettings] = useState(false);
  const [weighted, setWeighted] = useState(data.weighted);
  const [weights, setWeights] = useState<Record<number, string>>(Object.fromEntries(data.groups.map((g) => [g.id, String(g.weight)])));
  const [drops, setDrops] = useState<Record<number, string>>(Object.fromEntries(data.groups.map((g) => [g.id, String(g.dropLowest)])));
  const saveSettings = async () => {
    try { localStorage.setItem(COLOR_KEY, JSON.stringify(colors)); } catch { /* private window */ }
    const parsed = Object.fromEntries(data.groups.map((g) => [g.id, Number(weights[g.id])]));
    const dropped = Object.fromEntries(data.groups.map((g) => [g.id, Number(drops[g.id] || 0)]));
    const r = await saveGradebookSettingsAction(sectionId, weighted, parsed, dropped);
    if (r.error) return setError(r.error);
    toast("Gradebook settings saved.");
    setSettings(false);
    router.refresh();
  };

  // ── Import and export ──
  const file = useRef<HTMLInputElement>(null);
  const exportCsv = async () => {
    const { text, name } = await exportGradesAction(sectionId);
    saveTextFile(text, name, "text/csv");
  };
  const importCsv = async (f: File | undefined) => {
    if (!f) return;
    const r = await importGradesAction(sectionId, await f.text());
    if (file.current) file.current.value = "";
    if (r.error) return toast(r.error, "error");
    toast(`${r.saved} grade${r.saved === 1 ? "" : "s"} imported.`);
    router.refresh();
  };

  const head = { display: "flex", gap: 8, flexWrap: "wrap" as const, alignItems: "end", margin: "0 0 12px" };
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, margin: "0 0 12px" }}>
        <Heading level="h1">Grades</Heading>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <LinkButton href={`/courses/${sectionId}/gradebook/individual`}>Individual View</LinkButton>
          {data.canGrade && <LinkButton href={`/courses/${sectionId}/gradebook/history`}>Gradebook History</LinkButton>}
          {data.canFinal && <LinkButton href={`/courses/${sectionId}/final-grades`}>Final Grades</LinkButton>}
          {data.canGrade && !data.assignments.some((a) => a.title === "Participation") && <Button onClick={() => { setError(""); setPart("10"); }}>Add Participation</Button>}
          {data.canGrade && <Button onClick={() => file.current?.click()}>Import</Button>}
          {data.canGrade && <Button onClick={() => void exportCsv()}>Export</Button>}
          {data.canSettings && <Button onClick={() => { setError(""); setSettings(true); }}>Gradebook Settings</Button>}
          <input ref={file} type="file" accept=".csv,text/csv" aria-label="Choose a grade file" style={{ display: "none" }} onChange={(e) => void importCsv(e.target.files?.[0])} />
        </div>
      </div>

      <div style={head}>
        <div style={{ width: 240 }}><TextInput type="search" renderLabel={<ScreenReaderContent>Search students</ScreenReaderContent>} placeholder="Search students" value={q} onChange={(_e, v) => setQ(v)} /></div>
        <div style={{ width: 220 }}>
          <SimpleSelect renderLabel={<ScreenReaderContent>Assignment group</ScreenReaderContent>} value={group} onChange={(_e, d) => setGroup(String(d.value))}>
            <SimpleSelect.Option id="g-all" value="all">All assignment groups</SimpleSelect.Option>
            {data.groups.map((g) => <SimpleSelect.Option key={g.id} id={`g-${g.id}`} value={String(g.id)}>{g.name}</SimpleSelect.Option>)}
          </SimpleSelect>
        </div>
        <div style={{ width: 200 }}>
          <SimpleSelect renderLabel={<ScreenReaderContent>Status</ScreenReaderContent>} value={status} onChange={(_e, d) => setStatus(String(d.value))}>
            <SimpleSelect.Option id="st-all" value="all">All statuses</SimpleSelect.Option>
            {TAGS.map(([t, label]) => <SimpleSelect.Option key={t} id={`st-${t}`} value={t}>{label}</SimpleSelect.Option>)}
          </SimpleSelect>
        </div>
        <Checkbox label="Calculate based only on graded assignments" checked={onlyGraded} onChange={(e) => setOnlyGraded(e.target.checked)} />
      </div>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", margin: "0 0 12px" }} aria-label="Colour key">
        {TAGS.map(([t, label]) => <span key={t} style={{ background: colors[t], color: "#1D2125", padding: "2px 8px", borderRadius: 4, fontSize: 13 }}>{label}</span>)}
        {data.weighted && <Text size="small" color="secondary">Total is weighted by assignment groups.</Text>}
      </div>

      {data.assignments.length === 0 ? <Text as="p">There are no published assignments yet.</Text> : (
        <div style={{ overflowX: "auto" }}>
          <Table caption="Gradebook">
            <Table.Head>
              <Table.Row>
                {[
                  <Table.ColHeader key="name" id="gb-name">Student</Table.ColHeader>,
                  ...columns.map((c) => (
                    <Table.ColHeader key={c.id} id={`gb-a${c.id}`}>
                      <Link href={`/courses/${sectionId}/assignments/${c.id}`}>{c.title}</Link>
                      <div style={{ fontWeight: 400, fontSize: 12 }}>out of {c.points}{data.groups.find((g) => g.id === c.groupId) ? ` · ${data.groups.find((g) => g.id === c.groupId)!.name}` : ""}</div>
                    </Table.ColHeader>
                  )),
                  ...(data.rule.kind === "NONE" ? [] : [<Table.ColHeader key="att" id="gb-att">Attendance</Table.ColHeader>]),
                  <Table.ColHeader key="total" id="gb-total">Total</Table.ColHeader>,
                ]}
              </Table.Row>
            </Table.Head>
            <Table.Body>
              {rows.map((r) => {
                const total = totalOf(r.cells);
                const tags = tagsOf(r.cells);
                return (
                  <Table.Row key={r.studentId}>
                    {[
                    <Table.RowHeader key="name">{r.name}<div style={{ fontWeight: 400, fontSize: 12 }}>{r.rollNo}</div>{!r.eligible && <Text size="x-small" color="danger">Not eligible</Text>}</Table.RowHeader>,
                    ...columns.map((c) => {
                      const cell = r.cells[c.i];
                      const tag = TAGS.find(([t]) => t === tags[c.i]);
                      const text = cell.excused ? "EX" : cell.score ?? "–";
                      return (
                        <Table.Cell key={c.id}>
                          <div className={tag ? "k-tagged" : undefined} style={{ background: tag ? colors[tag[0]] : undefined, color: tag ? "#1D2125" : undefined, margin: -8, padding: 8, minHeight: 24 }}>
                            {data.canGrade ? (
                              <Button size="small" withBackground={false} aria-label={`${r.name}, ${c.title}: ${text}${tag ? `, ${tag[1]}` : ""}. Grade`} onClick={() => { setError(""); setEdit({ studentId: r.studentId, ai: c.i, score: cell.score == null ? "" : String(cell.score), reason: "" }); }}>{text}</Button>
                            ) : <span>{text}</span>}
                            {tag && <div style={{ fontSize: 11 }}>{tag[1]}</div>}
                          </div>
                        </Table.Cell>
                      );
                    }),
                    ...(data.rule.kind === "NONE" ? [] : [<Table.Cell key="att">{`${r.attendanceMarks}${r.attendancePct == null ? "" : ` (${r.attendancePct}%)`}`}</Table.Cell>]),
                    <Table.Cell key="total"><strong>{total == null ? "–" : `${total}%`}</strong></Table.Cell>,
                    ]}
                  </Table.Row>
                );
              })}
            </Table.Body>
          </Table>
          {rows.length === 0 && <Text as="p">No student matches these filters.</Text>}
        </div>
      )}

      <Modal open={!!edit} onDismiss={() => setEdit(null)} label="Grade" size="small" shouldCloseOnDocumentClick>
        <Modal.Header><Heading level="h2">{editRow?.name}: {edit && data.assignments[edit.ai].title}</Heading></Modal.Header>
        <Modal.Body>
          {edit && (
            <div style={{ display: "grid", gap: 12 }}>
              {editRow && !editRow.eligible && <Text color="danger" as="p" role="alert">Not eligible for final exam: attendance is {editRow.attendancePct}% (below 75%).</Text>}
              <TextInput renderLabel={`Score (out of ${data.assignments[edit.ai].points})`} value={edit.score} onChange={(_e, v) => setEdit({ ...edit, score: v })} />
              {editCell?.score != null && <TextInput renderLabel="Reason for the change" value={edit.reason} onChange={(_e, v) => setEdit({ ...edit, reason: v })} />}
              <Text size="small" color="secondary">Every change is kept in Gradebook History.</Text>
              {error && <Text color="danger" as="p" role="alert">{error}</Text>}
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={() => setEdit(null)} margin="0 x-small 0 0">Cancel</Button>
          <Button color="primary" onClick={() => void saveCell()}>Save</Button>
        </Modal.Footer>
      </Modal>

      <Modal open={part !== null} onDismiss={() => setPart(null)} label="Add Participation" size="small" shouldCloseOnDocumentClick>
        <Modal.Header><Heading level="h2">Add Participation column</Heading></Modal.Header>
        <Modal.Body>
          <div style={{ display: "grid", gap: 12 }}>
            <TextInput renderLabel="Points" value={part ?? ""} onChange={(_e, v) => setPart(v)} />
            <Text size="small" color="secondary">You type a mark for each student in the gradebook. Students hand in nothing. Changes are kept in Gradebook History.</Text>
            {error && <Text color="danger" as="p" role="alert">{error}</Text>}
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={() => setPart(null)} margin="0 x-small 0 0">Cancel</Button>
          <Button color="primary" onClick={() => void addPart()}>Add</Button>
        </Modal.Footer>
      </Modal>

      <Modal open={settings} onDismiss={() => setSettings(false)} label="Gradebook Settings" size="small" shouldCloseOnDocumentClick>
        <Modal.Header><Heading level="h2">Gradebook Settings</Heading></Modal.Header>
        <Modal.Body>
          <div style={{ display: "grid", gap: 12 }}>
            <Checkbox variant="toggle" label="Weight the final grade by assignment groups" checked={weighted} onChange={(e) => setWeighted(e.target.checked)} />
            {data.groups.map((g) => (
              <div key={g.id} style={{ display: "grid", gap: 12 }}>
                <TextInput renderLabel={`${g.name} weight (%)`} value={weights[g.id]} onChange={(_e, v) => setWeights({ ...weights, [g.id]: v })} />
                <TextInput renderLabel={`${g.name}: ignore the lowest scores (0 = off)`} value={drops[g.id]} onChange={(_e, v) => setDrops({ ...drops, [g.id]: v })} />
              </div>
            ))}
            <Heading level="h3">Status colours</Heading>
            {TAGS.map(([t, label]) => (
              <label key={t} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input type="color" value={colors[t]} onChange={(e) => setColors({ ...colors, [t]: e.target.value })} aria-label={`${label} colour`} />
                {label}
              </label>
            ))}
            <Text size="small" color="secondary">Colours are saved in this browser only.</Text>
            {error && <Text color="danger" as="p" role="alert">{error}</Text>}
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={() => setSettings(false)} margin="0 x-small 0 0">Cancel</Button>
          <Button color="primary" onClick={() => void saveSettings()}>Save</Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
