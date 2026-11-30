"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Checkbox, Heading, Modal, Pill, SimpleSelect, Table, Tabs, Text, TextArea, TextInput, useToast } from "./ui";
import { copyAction, exportAction, importAction, saveCrossListAction, saveDetailsAction, saveFeaturesAction, saveNavAction, setPublishedAction } from "@/actions/course-settings";
import { enterStudentViewAction } from "@/actions/student-view";
import { APPS, FEATURES, HOME_PAGES, LANGUAGES, TIME_ZONES, VISIBILITY } from "@/lib/course-settings";
import { saveTextFile } from "@/lib/download";
import type { loadSettings } from "@/data/course-settings";

type Data = Awaited<ReturnType<typeof loadSettings>>;
type Result = { error?: string };

const options = (list: readonly (string | readonly [string, string])[]) =>
  list.map((o) => { const [k, label] = typeof o === "string" ? [o, o] : o; return <SimpleSelect.Option key={k} id={`o-${k}`} value={k}>{label}</SimpleSelect.Option>; });

// Course Settings: five tabs like Canvas. `children` is the attendance-marks form, shown under Course Details.
export default function SettingsView({ data, children }: { data: Data; children: React.ReactNode }) {
  const router = useRouter();
  const toast = useToast();
  const { sectionId } = data;
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("details");

  const act = async (work: Promise<Result>, done: string) => {
    const r = await work;
    if (r.error) { setError(r.error); toast(r.error, "error"); return false; }
    setError("");
    toast(done);
    router.refresh();
    return true;
  };

  // Course Details
  const [d, setD] = useState({ timeZone: data.settings.timeZone, language: data.settings.language, visibility: data.settings.visibility, description: data.settings.description, homePage: data.homePage });
  const exportCourse = async () => {
    const { text, name } = await exportAction(sectionId);
    saveTextFile(text, name, "application/json");
  };
  const importCourse = async (f: File | undefined) => {
    if (!f) return;
    const r = await importAction(sectionId, await f.text());
    if (file.current) file.current.value = "";
    if (r.error) return toast(r.error, "error");
    toast(r.message ?? "Imported.");
    router.refresh();
  };

  // Navigation
  const [menu, setMenu] = useState(data.menu);
  const [dragging, setDragging] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= menu.length || from === to) return;
    const next = [...menu];
    next.splice(to, 0, next.splice(from, 1)[0]);
    setMenu(next);
  };

  // Sections
  const [crossing, setCrossing] = useState(false);
  const [codes, setCodes] = useState(data.settings.crossList.join(", "));

  // Feature Options
  const [features, setFeatures] = useState<Record<string, boolean>>(data.settings.features);

  return (
    <>
      <Heading level="h1" margin="0 0 medium">Settings</Heading>
      <Tabs onRequestTabChange={(_e, t) => setTab(String(t.id))}>
        <Tabs.Panel id="details" renderTitle="Course Details" isSelected={tab === "details"} padding="medium 0 0">
          <div style={{ display: "grid", gap: 12, maxWidth: 520 }}>
            <TextInput renderLabel="Name" value={data.title} interaction="readonly" />
            <TextInput renderLabel="Course code" value={data.code} interaction="readonly" />
            <TextInput renderLabel="Term" value={data.term} interaction="readonly" />
            <SimpleSelect renderLabel="Time zone" value={d.timeZone} onChange={(_e, o) => setD({ ...d, timeZone: String(o.value) })}>{options(TIME_ZONES)}</SimpleSelect>
            <SimpleSelect renderLabel="Language" value={d.language} onChange={(_e, o) => setD({ ...d, language: String(o.value) })}>{options(LANGUAGES)}</SimpleSelect>
            <SimpleSelect renderLabel="Visibility" value={d.visibility} onChange={(_e, o) => setD({ ...d, visibility: String(o.value) })}>{options(VISIBILITY)}</SimpleSelect>
            <SimpleSelect renderLabel="Course home page" value={d.homePage} onChange={(_e, o) => setD({ ...d, homePage: String(o.value) })}>{options(HOME_PAGES)}</SimpleSelect>
            <TextArea label="Description" value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} height="6rem" />
            {error && <Text color="danger" as="p" role="alert">{error}</Text>}
            <div><Button color="primary" onClick={() => void act(saveDetailsAction(sectionId, d), "Course details saved.")}>Update Course Details</Button></div>
          </div>

          <Heading level="h2" margin="large 0 small">Course status</Heading>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <Pill color={data.published ? "success" : "info"}>{data.published ? "Published" : "Unpublished"}</Pill>
            <Button onClick={() => void act(setPublishedAction(sectionId, !data.published), data.published ? "Course unpublished." : "Course published.")}>{data.published ? "Unpublish" : "Publish"}</Button>
          </div>
          <Text as="p" size="small" color="secondary">Students cannot open an unpublished course.</Text>

          <Heading level="h2" margin="large 0 small">Course content</Heading>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Button onClick={() => void enterStudentViewAction(sectionId)}>Student View</Button>
            <Button onClick={() => void exportCourse()}>Export Course Content</Button>
            <Button onClick={() => file.current?.click()}>Import Course Content</Button>
            <Button onClick={() => { if (confirm("Make a copy of this course as a new section?")) void act(copyAction(sectionId), "Course copied."); }}>Copy this Course</Button>
            <input ref={file} type="file" accept="application/json,.json" aria-label="Choose an export file" style={{ display: "none" }} onChange={(e) => void importCourse(e.target.files?.[0])} />
          </div>
          <Text as="p" size="small" color="secondary">Export and Copy carry the syllabus, pages, announcements, assignments, quizzes (with item banks) and modules. Assignments and quizzes come in hidden and with no dates. Grades, files and discussions stay behind.</Text>

          <Heading level="h2" margin="large 0 small">Attendance marks</Heading>
          <Text as="p" color="secondary">Attendance marks are worked out from the attendance record and show in the Grades tab.</Text>
          {children}
        </Tabs.Panel>

        <Tabs.Panel id="sections" renderTitle="Sections" isSelected={tab === "sections"} padding="medium 0 0">
          <Table caption="Sections of this course">
            <Table.Head><Table.Row><Table.ColHeader id="s-code">Section</Table.ColHeader><Table.ColHeader id="s-status">Status</Table.ColHeader></Table.Row></Table.Head>
            <Table.Body>
              {data.siblings.map((s) => (
                <Table.Row key={s.id}>
                  <Table.RowHeader>{s.code}{s.id === sectionId && <Pill margin="0 0 0 x-small">This section</Pill>}</Table.RowHeader>
                  <Table.Cell>{s.published ? "Published" : "Unpublished"}</Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
          <Text as="p">{data.settings.crossList.length ? `Cross-listed with: ${data.settings.crossList.join(", ")}` : "This section is not cross-listed."}</Text>
          <Button onClick={() => { setError(""); setCrossing(true); }}>Cross-List this Section</Button>
          <Text as="p" size="small" color="secondary">Demo only: the list is saved, but the sections are not merged.</Text>
          <Modal open={crossing} onDismiss={() => setCrossing(false)} label="Cross-List this Section" size="small" shouldCloseOnDocumentClick>
            <Modal.Header><Heading level="h2">Cross-List this Section</Heading></Modal.Header>
            <Modal.Body>
              <TextInput renderLabel="Section codes, separated by commas" value={codes} onChange={(_e, v) => setCodes(v)} />
              <Text as="p" size="small" color="secondary">Use the code of another section in the same term. Leave empty to clear.</Text>
              {error && <Text color="danger" as="p" role="alert">{error}</Text>}
            </Modal.Body>
            <Modal.Footer>
              <Button onClick={() => setCrossing(false)} margin="0 x-small 0 0">Cancel</Button>
              <Button color="primary" onClick={async () => { if (await act(saveCrossListAction(sectionId, codes.split(",")), "Cross-list saved.")) setCrossing(false); }}>Save</Button>
            </Modal.Footer>
          </Modal>
        </Tabs.Panel>

        <Tabs.Panel id="navigation" renderTitle="Navigation" isSelected={tab === "navigation"} padding="medium 0 0">
          <Text as="p">Drag items to reorder them, or use the arrows. Hidden items are not shown to students.</Text>
          <ul style={{ listStyle: "none", padding: 0, margin: "0 0 16px", maxWidth: 420 }}>
            {menu.map((m, i) => (
              <li
                key={m.key} draggable onDragStart={() => setDragging(i)} onDragOver={(e) => e.preventDefault()}
                onDrop={() => { if (dragging != null) move(dragging, i); setDragging(null); }}
                style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 4, margin: "0 0 6px", background: "var(--card)", cursor: "grab", opacity: m.hidden ? 0.6 : 1 }}
              >
                <span aria-hidden>⠿</span>
                <span style={{ flex: 1 }}>{m.label}{m.hidden && <Pill margin="0 0 0 x-small" color="info">Hidden</Pill>}</span>
                <Button size="small" aria-label={`Move ${m.label} up`} interaction={i === 0 ? "disabled" : "enabled"} onClick={() => move(i, i - 1)}>↑</Button>
                <Button size="small" aria-label={`Move ${m.label} down`} interaction={i === menu.length - 1 ? "disabled" : "enabled"} onClick={() => move(i, i + 1)}>↓</Button>
                {m.key !== "home" && m.key !== "settings" && (
                  <Button size="small" onClick={() => setMenu(menu.map((x) => (x.key === m.key ? { ...x, hidden: !x.hidden } : x)))}>{m.hidden ? `Show ${m.label}` : `Hide ${m.label}`}</Button>
                )}
              </li>
            ))}
          </ul>
          {error && <Text color="danger" as="p" role="alert">{error}</Text>}
          <Button color="primary" onClick={() => void act(saveNavAction(sectionId, menu.map((m) => m.key), menu.filter((m) => m.hidden).map((m) => m.key)), "Navigation saved.")}>Save</Button>
        </Tabs.Panel>

        <Tabs.Panel id="apps" renderTitle="Apps" isSelected={tab === "apps"} padding="medium 0 0">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
            {APPS.map(([name, text]) => (
              <div key={name} style={{ border: "1px solid var(--border)", borderRadius: 4, padding: 16 }}>
                <Heading level="h3">{name}</Heading>
                <Text as="p" size="small">{text}</Text>
                <Pill>Demo only</Pill>
              </div>
            ))}
          </div>
        </Tabs.Panel>

        <Tabs.Panel id="features" renderTitle="Feature Options" isSelected={tab === "features"} padding="medium 0 0">
          <div style={{ display: "grid", gap: 10, margin: "0 0 16px" }}>
            {FEATURES.map(([k, label]) => <Checkbox key={k} variant="toggle" label={label} checked={!!features[k]} onChange={(e) => setFeatures({ ...features, [k]: e.target.checked })} />)}
          </div>
          <Text as="p" size="small" color="secondary">Demo only: these switches are saved, but they do not change how the course works.</Text>
          <Button color="primary" onClick={() => void act(saveFeaturesAction(sectionId, features), "Feature options saved.")}>Update Feature Options</Button>
        </Tabs.Panel>
      </Tabs>
    </>
  );
}
