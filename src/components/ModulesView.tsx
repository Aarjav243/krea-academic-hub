"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Checkbox, DateField, EmptyState, Heading, KebabMenu, Modal, Pill, SimpleSelect, SortableTable, Text, TextInput, useToast } from "./ui";
import LinkButton from "./LinkButton";
import {
  copyItemAction, deleteItemAction, deleteModuleAction, duplicateItemAction, duplicateModuleAction, indentItemAction, moveItemAction, moveModuleAction,
  saveItemAction, saveModuleAction, sendItemAction, setPublishedAction, uploadItemAction,
} from "@/actions/modules";
import { fmtDateTime, fmtShortDate } from "@/lib/format";
import { requirementsFor, parseRequirement, ITEM_TYPES } from "@/lib/modules";
import { addUploads } from "@/lib/upload-client";
import type { loadModuleProgress, loadModules } from "@/data/modules";

type Data = Awaited<ReturnType<typeof loadModules>>;
type Mod = Data["modules"][number];
type Item = Mod["items"][number];
type Result = { error?: string };

const TYPE_LABEL: Record<string, string> = { header: "Text header", page: "Page", assignment: "Assignment", quiz: "Quiz", discussion: "Discussion", file: "File", link: "External link" };
const BORDER = "1px solid var(--border)";

const requirementText = (text: string | null) => {
  const r = parseRequirement(text);
  return !r ? "" : r.kind === "view" ? "Must view" : r.kind === "submit" ? "Must submit" : `Score at least ${r.min}`;
};

type Dialog =
  | { t: "module"; m?: Mod }
  | { t: "item"; moduleId: number; item?: Item }
  | { t: "move" | "send" | "copy"; item: Item };

export default function ModulesView({ data, lockedItem }: { data: Data; lockedItem: number | null }) {
  const router = useRouter();
  const toast = useToast();
  const { sectionId, canEdit, modules } = data;
  const [closed, setClosed] = useState<Set<number>>(new Set());
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const drag = useRef<{ kind: "item" | "module"; id: number } | null>(null);
  const allClosed = modules.length > 0 && modules.every((m) => closed.has(m.id));

  // one place for the small actions (publish, delete, move): show a problem as a toast, otherwise refresh the page data
  const act = async (work: Promise<Result>, done?: string) => {
    const r = await work;
    if (r.error) return toast(r.error, "error");
    if (done) toast(done);
    router.refresh();
  };
  const toggle = (id: number) => setClosed((c) => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const dropOnItem = (target: Item, m: Mod) => {
    const d = drag.current;
    drag.current = null;
    if (d?.kind !== "item" || d.id === target.id) return;
    act(moveItemAction(sectionId, d.id, m.id, m.items.filter((i) => i.id !== d.id).findIndex((i) => i.id === target.id)));
  };
  const dropOnModule = (target: Mod, atEnd: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.kind === "item" && atEnd) act(moveItemAction(sectionId, d.id, target.id, target.items.filter((i) => i.id !== d.id).length));
    else if (d.kind === "module" && d.id !== target.id) act(moveModuleAction(sectionId, d.id, modules.filter((m) => m.id !== d.id).findIndex((m) => m.id === target.id)));
  };

  const lockedName = lockedItem ? modules.flatMap((m) => m.items).find((i) => i.id === lockedItem)?.title : null;

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 16px", flexWrap: "wrap", gap: 8 }}>
        <Heading level="h1">Modules</Heading>
        <div style={{ display: "flex", gap: 8 }}>
          <Button onClick={() => setClosed(allClosed ? new Set() : new Set(modules.map((m) => m.id)))} interaction={modules.length ? "enabled" : "disabled"}>{allClosed ? "Expand All" : "Collapse All"}</Button>
          {data.canViewProgress && <LinkButton href={`/courses/${sectionId}/modules/progress`}>View Progress</LinkButton>}
          {canEdit && <Button color="primary" onClick={() => setDialog({ t: "module" })}>+ Module</Button>}
        </div>
      </div>

      {lockedItem && <Alert variant="warning" margin="0 0 medium">{lockedName ? `"${lockedName}" is locked right now.` : "That item is locked right now."} See the module for what unlocks it.</Alert>}

      {!modules.length && <EmptyState title="No modules yet" message={canEdit ? "Add a module to organise readings, slides and assignments by week." : "Your teacher has not published any modules yet."} />}

      {modules.map((m, mi) => {
        const open = !closed.has(m.id);
        return (
          <section key={m.id} aria-label={m.name} style={{ border: BORDER, borderRadius: 4, marginBottom: 16, opacity: m.published ? 1 : 0.85 }}
            onDragOver={canEdit ? (e) => e.preventDefault() : undefined} onDrop={canEdit ? (e) => { e.preventDefault(); dropOnModule(m, true); } : undefined}>
            <div draggable={canEdit} onDragStart={canEdit ? (e) => { drag.current = { kind: "module", id: m.id }; e.dataTransfer.effectAllowed = "move"; } : undefined}
              style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 16px", background: "var(--head)", cursor: canEdit ? "grab" : undefined }}>
              <button type="button" aria-expanded={open} aria-label={`${open ? "Collapse" : "Expand"} ${m.name}`} onClick={() => toggle(m.id)}
                style={{ background: "none", border: 0, cursor: "pointer", fontSize: 16, width: 24 }}>{open ? "▾" : "▸"}</button>
              <div style={{ flex: 1, minWidth: 0 }}>
                <Heading level="h3" as="h2">{m.name}</Heading>
                {(m.reason || (canEdit && m.unlockAt)) && <Text size="small" color="secondary">{m.reason ?? `Unlocks ${fmtShortDate(m.unlockAt!)}`}</Text>}
              </div>
              {m.state === "locked" && <Pill color="danger">Locked</Pill>}
              {m.state === "complete" && <Pill color="success">Complete</Pill>}
              {m.state === "in_progress" && <Pill color="primary">In progress</Pill>}
              {canEdit && (
                <>
                  <Button size="small" onClick={() => act(setPublishedAction(sectionId, "module", m.id, !m.published))} aria-label={`${m.published ? "Unpublish" : "Publish"} ${m.name}`}>
                    {m.published ? "Published" : "Unpublished"}
                  </Button>
                  <KebabMenu label={`Manage ${m.name}`} items={[
                    { label: "Edit module", onSelect: () => setDialog({ t: "module", m }) },
                    { label: "Add item", onSelect: () => setDialog({ t: "item", moduleId: m.id }) },
                    { label: "Duplicate module", onSelect: () => act(duplicateModuleAction(sectionId, m.id), "Module duplicated (unpublished).") },
                    ...(mi > 0 ? [{ label: "Move up", onSelect: () => act(moveModuleAction(sectionId, m.id, mi - 1)) }] : []),
                    ...(mi < modules.length - 1 ? [{ label: "Move down", onSelect: () => act(moveModuleAction(sectionId, m.id, mi + 1)) }] : []),
                    { label: "Delete module", onSelect: () => { if (confirm(`Delete "${m.name}" and the ${m.items.length} item(s) in it? The assignments, pages and files themselves stay.`)) act(deleteModuleAction(sectionId, m.id), "Module deleted."); } },
                  ]} />
                </>
              )}
            </div>
            {open && (
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {m.items.map((i, ii) => (
                  <ItemRow key={i.id} item={i} m={m} ii={ii} sectionId={sectionId} canEdit={canEdit} act={act} setDialog={setDialog}
                    onDragStart={() => { drag.current = { kind: "item", id: i.id }; }} onDrop={() => dropOnItem(i, m)} />
                ))}
                {!m.items.length && <li style={{ padding: "12px 16px", borderTop: BORDER }}><Text color="secondary">{canEdit ? "No items yet. Drop one here or use Add item." : "Nothing here yet."}</Text></li>}
              </ul>
            )}
          </section>
        );
      })}

      {dialog?.t === "module" && <ModuleDialog key={dialog.m?.id ?? "new"} data={data} m={dialog.m} onClose={() => setDialog(null)} />}
      {dialog?.t === "item" && <ItemDialog key={dialog.item?.id ?? "new"} data={data} moduleId={dialog.moduleId} item={dialog.item} onClose={() => setDialog(null)} />}
      {dialog?.t === "move" && <MoveDialog data={data} item={dialog.item} onClose={() => setDialog(null)} />}
      {dialog?.t === "send" && <SendDialog data={data} item={dialog.item} onClose={() => setDialog(null)} />}
      {dialog?.t === "copy" && <CopyDialog data={data} item={dialog.item} onClose={() => setDialog(null)} />}
    </>
  );
}

function ItemRow({ item: i, m, ii, sectionId, canEdit, act, setDialog, onDragStart, onDrop }: {
  item: Item; m: Mod; ii: number; sectionId: number; canEdit: boolean; act: (w: Promise<Result>, done?: string) => Promise<void>; setDialog: (d: Dialog) => void; onDragStart: () => void; onDrop: () => void;
}) {
  const req = requirementText(i.requirement);
  const href = `/courses/${sectionId}/modules/items/${i.id}`;
  const meta = [TYPE_LABEL[i.type], i.points != null ? `${i.points} pts` : null, i.dueAt ? `Due ${fmtDateTime(i.dueAt)}` : null].filter(Boolean).join(" | ");
  return (
    <li draggable={canEdit} onDragStart={canEdit ? (e) => { e.stopPropagation(); e.dataTransfer.effectAllowed = "move"; onDragStart(); } : undefined}
      onDragOver={canEdit ? (e) => e.preventDefault() : undefined} onDrop={canEdit ? (e) => { e.preventDefault(); e.stopPropagation(); onDrop(); } : undefined}
      style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 16px", paddingLeft: 16 + i.indent * 24, borderTop: BORDER, cursor: canEdit ? "grab" : undefined }}>
      <span aria-hidden className="text-green-700" style={{ width: 18, fontWeight: 700 }}>{i.done ? "✓" : ""}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        {i.type === "header" ? <Text weight="bold">{i.title}</Text>
          : i.locked ? <Text color="secondary" weight="bold">{i.title}</Text>
          // a plain link on purpose: opening an item records the view, so it must not be prefetched
          : <a href={href} style={{ color: "var(--brand)", fontWeight: 700 }}>{i.title}</a>}
        {i.type !== "header" && <div><Text size="small" color="secondary">{meta}{req && ` | ${req}`}</Text></div>}
      </div>
      {i.locked && <Pill color="danger">Locked</Pill>}
      {canEdit && (
        <>
          <Pill color={i.published ? "success" : "info"}>{i.published ? "Published" : "Unpublished"}</Pill>
          <KebabMenu label={`Manage ${i.title}`} items={[
            { label: "Edit", onSelect: () => setDialog({ t: "item", moduleId: m.id, item: i }) },
            { label: i.published ? "Unpublish" : "Publish", onSelect: () => act(setPublishedAction(sectionId, "item", i.id, !i.published)) },
            { label: "Indent", onSelect: () => act(indentItemAction(sectionId, i.id, 1)) },
            { label: "Outdent", onSelect: () => act(indentItemAction(sectionId, i.id, -1)) },
            ...(ii > 0 ? [{ label: "Move up", onSelect: () => act(moveItemAction(sectionId, i.id, m.id, ii - 1)) }] : []),
            ...(ii < m.items.length - 1 ? [{ label: "Move down", onSelect: () => act(moveItemAction(sectionId, i.id, m.id, ii + 1)) }] : []),
            { label: "Move to…", onSelect: () => setDialog({ t: "move", item: i }) },
            { label: "Duplicate", onSelect: () => act(duplicateItemAction(sectionId, i.id), "Item duplicated (unpublished).") },
            { label: "Send to…", onSelect: () => setDialog({ t: "send", item: i }) },
            { label: "Copy to…", onSelect: () => setDialog({ t: "copy", item: i }) },
            { label: "Remove", onSelect: () => { if (confirm(`Remove "${i.title}" from this module?`)) act(deleteItemAction(sectionId, i.id), "Item removed."); } },
          ]} />
        </>
      )}
    </li>
  );
}

// ---- dialogs --------------------------------------------------------------------------------------------------------------------------

// The shell every dialog shares: a title, an error line, Cancel and a main button that waits while the work runs.
function Shell({ title, onClose, onSave, saveLabel = "Save", error, busy, children }: {
  title: string; onClose: () => void; onSave: () => void; saveLabel?: string; error: string; busy: boolean; children: React.ReactNode;
}) {
  return (
    <Modal open onDismiss={onClose} label={title} size="small" shouldCloseOnDocumentClick={false}>
      <Modal.Header><Heading level="h2">{title}</Heading></Modal.Header>
      <Modal.Body>
        {children}
        {error && <Text color="danger" as="p" role="alert">{error}</Text>}
      </Modal.Body>
      <Modal.Footer>
        <Button onClick={onClose} margin="0 x-small 0 0">Cancel</Button>
        <Button color="primary" onClick={onSave} interaction={busy ? "disabled" : "enabled"}>{busy ? "Working…" : saveLabel}</Button>
      </Modal.Footer>
    </Modal>
  );
}

// Runs a dialog's save: closes and refreshes when it worked, otherwise keeps the dialog open with the message.
function useSave(onClose: () => void) {
  const router = useRouter();
  const toast = useToast();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (work: Promise<Result>, done: string) => {
    setBusy(true);
    const r = await work.finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    toast(done);
    onClose();
    router.refresh();
  };
  return { error, setError, busy, save };
}

const Gap = () => <div style={{ height: 12 }} />;

function ModuleDialog({ data, m, onClose }: { data: Data; m?: Mod; onClose: () => void }) {
  const { error, busy, save } = useSave(onClose);
  const [name, setName] = useState(m?.name ?? "");
  const [unlock, setUnlock] = useState(m?.unlockAt ? m.unlockAt.toISOString() : "");
  const [seq, setSeq] = useState(m?.requireSequential ?? false);
  const [prereq, setPrereq] = useState<number[]>(m?.prereqIds ?? []);
  const [published, setPublished] = useState(m?.published ?? false);
  const others = data.modules.filter((o) => o.id !== m?.id);
  return (
    <Shell title={m ? "Edit module" : "Add module"} onClose={onClose} error={error} busy={busy}
      onSave={() => save(saveModuleAction(data.sectionId, { id: m?.id ?? null, name, unlockAt: unlock, requireSequential: seq, prereqIds: prereq, published }), "Module saved.")}>
      <TextInput layout="stacked" display="block" renderLabel="Module name" value={name} onChange={(_e, v) => setName(v)} />
      <Gap />
      <DateField label="Lock until" value={unlock} onChange={setUnlock} />
      {others.length > 0 && (
        <fieldset style={{ border: 0, padding: 0, margin: "0 0 12px" }}>
          <legend style={{ fontWeight: 700 }}>Prerequisites (these must be complete first)</legend>
          {others.map((o) => <div key={o.id}><Checkbox label={o.name} checked={prereq.includes(o.id)} onChange={(e) => setPrereq(e.target.checked ? [...prereq, o.id] : prereq.filter((p) => p !== o.id))} /></div>)}
        </fieldset>
      )}
      <Checkbox label="Students must move through the items in order" checked={seq} onChange={(e) => setSeq(e.target.checked)} />
      <Gap />
      <Checkbox label="Published" checked={published} onChange={(e) => setPublished(e.target.checked)} />
    </Shell>
  );
}

function ItemDialog({ data, moduleId, item, onClose }: { data: Data; moduleId: number; item?: Item; onClose: () => void }) {
  const { error, setError, busy, save } = useSave(onClose);
  const [type, setType] = useState(item?.type ?? "page");
  const [title, setTitle] = useState(item && ["header", "link", "file"].includes(item.type) ? item.title : "");
  const [refId, setRefId] = useState<number | null>(null);
  const [url, setUrl] = useState(item?.url ?? "");
  const [indent, setIndent] = useState(item?.indent ?? 0);
  const parsed = parseRequirement(item?.requirement ?? null);
  const [req, setReq] = useState(parsed ? (parsed.kind === "view" ? "must_view" : parsed.kind === "submit" ? "must_submit" : "min_score") : "none");
  const [min, setMin] = useState(parsed?.kind === "score" ? String(parsed.min) : "");
  const [published, setPublished] = useState(item?.published ?? false);
  const fileRef = useRef<HTMLInputElement>(null);
  const picks = data.picks!;
  const list = type in picks ? (picks as unknown as Record<string, { id: number; title: string }[]>)[type] : null;
  const editing = item != null;
  const allowed = requirementsFor(type);
  const REQ_LABEL = { must_view: "View the item", must_submit: "Submit the assignment", min_score: "Score at least…" } as const;

  const submit = () => {
    const requirement = req === "none" || !(allowed as string[]).includes(req) ? null : req === "min_score" ? `min_score:${min.trim()}` : req;
    const fields = { type, title, refId: editing ? null : refId, url, indent, requirement, published }; // when editing, the thing the item points to stays
    if (type === "file" && !editing) {
      const file = fileRef.current?.files?.[0];
      if (!file) return setError("Choose a file to upload.");
      const form = new FormData();
      form.set("title", title); form.set("indent", String(indent)); form.set("requirement", requirement ?? ""); form.set("published", String(published));
      return save(addUploads(form, [file]).then((s) => s.error ? s : uploadItemAction(data.sectionId, moduleId, form)), "File added.");
    }
    return save(saveItemAction(data.sectionId, moduleId, item?.id ?? null, fields), "Item saved.");
  };

  return (
    <Shell title={editing ? "Edit item" : "Add item"} onClose={onClose} error={error} busy={busy} onSave={submit}>
      {!editing && (
        <>
          <SimpleSelect renderLabel="Add" value={type} onChange={(_e, d) => { setType(d.value as typeof type); setRefId(null); setReq("none"); }}>
            {ITEM_TYPES.map((t) => <SimpleSelect.Option key={t} id={t} value={t}>{TYPE_LABEL[t]}</SimpleSelect.Option>)}
          </SimpleSelect>
          <Gap />
        </>
      )}
      {!editing && list && (
        <>
          <SimpleSelect renderLabel={`Which ${type}?`} placeholder={list.length ? "Choose one" : `No ${type}s in this course yet`} value={refId == null ? "" : String(refId)} onChange={(_e, d) => setRefId(Number(d.value))}>
            {list.map((x) => <SimpleSelect.Option key={x.id} id={String(x.id)} value={String(x.id)}>{x.title}</SimpleSelect.Option>)}
          </SimpleSelect>
          <Gap />
        </>
      )}
      {(type === "header" || type === "link" || type === "file") && (
        <>
          <TextInput layout="stacked" display="block" renderLabel={type === "header" ? "Header text" : type === "link" ? "Link title" : "Title (optional, the file name is used if empty)"} value={title} onChange={(_e, v) => setTitle(v)} />
          <Gap />
        </>
      )}
      {type === "link" && (
        <>
          <TextInput layout="stacked" display="block" renderLabel="URL" value={url} onChange={(_e, v) => setUrl(v)} />
          <Text size="small" color="secondary">A Google Doc, Sheet or Slides file goes in as a link. Share it so the class can open it.</Text>
          <Gap />
        </>
      )}
      {type === "file" && !editing && (
        <>
          <label htmlFor="module-file" style={{ fontWeight: 700, display: "block", marginBottom: 4 }}>File</label>
          <input id="module-file" ref={fileRef} type="file" />
          <div><Text size="small" color="secondary">PDF, PowerPoint, Word, video or any file, up to 200 MB.</Text></div>
          <Gap />
        </>
      )}
      <SimpleSelect renderLabel="Indent" value={String(indent)} onChange={(_e, d) => setIndent(Number(d.value))}>
        {[0, 1, 2, 3, 4, 5].map((n) => <SimpleSelect.Option key={n} id={`i${n}`} value={String(n)}>{n === 0 ? "Not indented" : `${n} level${n === 1 ? "" : "s"}`}</SimpleSelect.Option>)}
      </SimpleSelect>
      {allowed.length > 0 && (
        <>
          <Gap />
          <SimpleSelect renderLabel="Requirement" value={req} onChange={(_e, d) => setReq(String(d.value))}>
            <SimpleSelect.Option id="none" value="none">No requirement</SimpleSelect.Option>
            {allowed.map((k) => <SimpleSelect.Option key={k} id={k} value={k}>{REQ_LABEL[k]}</SimpleSelect.Option>)}
          </SimpleSelect>
          {req === "min_score" && <TextInput layout="stacked" display="block" renderLabel="Minimum score (points)" value={min} onChange={(_e, v) => setMin(v)} />}
        </>
      )}
      <Gap />
      <Checkbox label="Published" checked={published} onChange={(e) => setPublished(e.target.checked)} />
    </Shell>
  );
}

function MoveDialog({ data, item, onClose }: { data: Data; item: Item; onClose: () => void }) {
  const { error, busy, save } = useSave(onClose);
  const here = data.modules.find((m) => m.items.some((i) => i.id === item.id))!;
  const [to, setTo] = useState(String(here.id));
  return (
    <Shell title={`Move "${item.title}"`} onClose={onClose} error={error} busy={busy} saveLabel="Move"
      onSave={() => save(moveItemAction(data.sectionId, item.id, Number(to), 9999), "Item moved.")}>
      <SimpleSelect renderLabel="Move to the end of" value={to} onChange={(_e, d) => setTo(String(d.value))}>
        {data.modules.map((m) => <SimpleSelect.Option key={m.id} id={`m${m.id}`} value={String(m.id)}>{m.name}</SimpleSelect.Option>)}
      </SimpleSelect>
    </Shell>
  );
}

function SendDialog({ data, item, onClose }: { data: Data; item: Item; onClose: () => void }) {
  const { error, busy, save } = useSave(onClose);
  const staff = data.picks!.staff;
  const [to, setTo] = useState(staff[0] ? String(staff[0].id) : "");
  return (
    <Shell title={`Send "${item.title}"`} onClose={onClose} error={staff.length ? error : "There is no other teacher or TA in this course to send to."} busy={busy} saveLabel="Send"
      onSave={() => to && save(sendItemAction(data.sectionId, item.id, Number(to)), "Sent.")}>
      <SimpleSelect renderLabel="Send to" value={to} onChange={(_e, d) => setTo(String(d.value))}>
        {staff.map((s) => <SimpleSelect.Option key={s.id} id={`s${s.id}`} value={String(s.id)}>{s.title}</SimpleSelect.Option>)}
      </SimpleSelect>
    </Shell>
  );
}

function CopyDialog({ data, item, onClose }: { data: Data; item: Item; onClose: () => void }) {
  const { error, busy, save } = useSave(onClose);
  const targets = data.picks!.targets;
  const [section, setSection] = useState(String(data.sectionId));
  const [mod, setMod] = useState("0");
  const mods = targets.find((t) => String(t.sectionId) === section)?.modules ?? [];
  return (
    <Shell title={`Copy "${item.title}"`} onClose={onClose} error={error} busy={busy} saveLabel="Copy"
      onSave={() => save(copyItemAction(data.sectionId, item.id, Number(section), Number(mod)), "Copied as an unpublished draft.")}>
      <SimpleSelect renderLabel="Copy to course" value={section} onChange={(_e, d) => { setSection(String(d.value)); setMod("0"); }}>
        {targets.map((t) => <SimpleSelect.Option key={t.sectionId} id={`c${t.sectionId}`} value={String(t.sectionId)}>{t.label}</SimpleSelect.Option>)}
      </SimpleSelect>
      <Gap />
      <SimpleSelect renderLabel="Into module" value={mod} onChange={(_e, d) => setMod(String(d.value))}>
        <SimpleSelect.Option id="new" value="0">A new module</SimpleSelect.Option>
        {mods.map((m) => <SimpleSelect.Option key={m.id} id={`n${m.id}`} value={String(m.id)}>{m.title}</SimpleSelect.Option>)}
      </SimpleSelect>
      <Gap />
      <Text size="small" color="secondary">Assignments, pages, quizzes and discussions are copied as drafts. A file is shared, not copied.</Text>
    </Shell>
  );
}

// ---- View Progress --------------------------------------------------------------------------------------------------------------------

type Progress = Awaited<ReturnType<typeof loadModuleProgress>>;
const STATE_TEXT = { locked: "Locked", complete: "Complete", in_progress: "In progress", not_started: "Not started", none: "No requirements" } as const;

export function ModuleProgress({ data }: { data: Progress }) {
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 16px" }}>
        <Heading level="h1">Module progress</Heading>
        <LinkButton href={`/courses/${data.sectionId}/modules`}>Back to Modules</LinkButton>
      </div>
      {!data.modules.length || !data.rows.length ? (
        <EmptyState title="Nothing to show yet" message="Progress appears once there are published modules and enrolled students." />
      ) : (
        <SortableTable caption="Student progress in each module" rows={data.rows} rowKey={(r) => r.id} pageSize={50}
          columns={[
            { id: "student", label: "Student", render: (r) => <>{r.name}{r.roll && <Text size="small" color="secondary"> ({r.roll})</Text>}</>, sortValue: (r) => r.name },
            ...data.modules.map((m, i) => ({
              id: `m${m.id}`, label: m.name,
              render: (r: Progress["rows"][number]) => { const c = r.cells[i]; return <>{STATE_TEXT[c.state]}{c.total > 0 && <Text size="small" color="secondary"> ({c.done}/{c.total})</Text>}</>; },
              sortValue: (r: Progress["rows"][number]) => (r.cells[i].total ? r.cells[i].done / r.cells[i].total : -1),
            })),
          ]} />
      )}
    </>
  );
}
