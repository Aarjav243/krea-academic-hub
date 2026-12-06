"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Checkbox, EmptyState, Heading, KebabMenu, Modal, Pill, ProgressBar, ScreenReaderContent, SimpleSelect, SortableTable, Text, TextInput, useToast } from "./ui";
import PdfPreview from "./PdfPreview";
import { createFolderAction, deleteAction, moveAction, renameAction, setHiddenAction, uploadFilesAction } from "@/actions/files";
import { addUploads } from "@/lib/upload-client";
import { canMoveFolder, fmtSize, folderPath, previewKind, QUOTA } from "@/lib/files";
import { fmtDateTime } from "@/lib/format";
import type { loadFiles } from "@/data/files";

type Data = Awaited<ReturnType<typeof loadFiles>>;
type Row =
  | { kind: "folder"; id: number; name: string; detail: string; createdAt: null; size: null; by: ""; hidden: false; mime: "" }
  | { kind: "file"; id: number; name: string; detail: string; createdAt: Date; size: number; by: string; hidden: boolean; mime: string };
type Result = { error?: string };

// The Files page of a course (sectionId set) or of the signed-in person (sectionId null): folders, a sortable table, search,
// select, download, and a preview window. Students of a course can look and download; staff can change things.
export default function FilesView({ data }: { data: Data }) {
  const router = useRouter();
  const toast = useToast();
  const { sectionId, canEdit } = data;
  const base = sectionId == null ? "/files" : `/courses/${sectionId}/files`;
  const upload = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]); // "file:3", "folder:4"
  const [preview, setPreview] = useState<Row | null>(null);
  const [dialog, setDialog] = useState<{ type: "folder" } | { type: "rename" | "move"; row: Row } | null>(null);
  const [text, setText] = useState("");
  const [into, setInto] = useState("top");
  const [error, setError] = useState("");

  const rows: Row[] = [
    ...data.folders.map((f): Row => ({ kind: "folder", id: f.id, name: f.name, detail: `${f.items} ${f.items === 1 ? "item" : "items"}`, createdAt: null, size: null, by: "", hidden: false, mime: "" })),
    ...data.files.map((f): Row => ({ kind: "file", id: f.id, name: f.name, detail: "", createdAt: f.createdAt, size: f.size, by: f.by, hidden: f.hidden, mime: f.mime })),
  ].filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()));
  const key = (r: Row) => `${r.kind}:${r.id}`;
  const go = (folder: number | null) => { setPicked([]); router.push(folder == null ? base : `${base}?folder=${folder}`); };

  const act = async (work: Promise<Result>, done: string) => {
    const r = await work;
    if (r.error) { toast(r.error, "error"); return false; }
    toast(done);
    router.refresh();
    return true;
  };
  const submitDialog = async () => {
    if (!dialog) return;
    const r =
      dialog.type === "folder" ? await createFolderAction(sectionId, data.folderId, text)
      : dialog.type === "rename" ? await renameAction(sectionId, dialog.row.kind, dialog.row.id, text)
      : await moveAction(sectionId, dialog.row.kind, dialog.row.id, into === "top" ? null : Number(into));
    if (r.error) return setError(r.error);
    setDialog(null);
    toast(dialog.type === "folder" ? "Folder added." : dialog.type === "rename" ? "Renamed." : "Moved.");
    router.refresh();
  };
  const openDialog = (d: NonNullable<typeof dialog>) => { setError(""); setText(d.type === "rename" ? d.row.name : ""); setInto("top"); setDialog(d); };

  const onUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    const form = new FormData();
    if (data.folderId != null) form.set("folder", String(data.folderId));
    await act(addUploads(form, files).then((s) => s.error ? s : uploadFilesAction(sectionId, form)), files.length === 1 ? "File uploaded." : "Files uploaded.");
    if (upload.current) upload.current.value = "";
  };
  const removeRows = async (list: Row[]) => {
    if (!confirm(list.length === 1 ? `Delete "${list[0].name}"?` : `Delete ${list.length} items?`)) return;
    for (const r of list) if (!(await act(deleteAction(sectionId, r.kind, r.id), `Deleted "${r.name}".`))) break;
    setPicked([]);
  };
  const download = (list: Row[]) => list.filter((r) => r.kind === "file").forEach((r, i) => setTimeout(() => { const a = document.createElement("a"); a.href = `/files/${r.id}?download=1`; a.click(); }, i * 400));

  const chosen = rows.filter((r) => picked.includes(key(r)));
  const folderLabel = (id: number) => folderPath(data.allFolders, id).map((f) => f.name).join(" / ");
  const moveTargets = dialog?.type === "move" ? data.allFolders.filter((f) => dialog.row.kind === "file" || canMoveFolder(data.allFolders, dialog.row.id, f.id)) : [];

  const columns = [
    {
      id: "pick", label: "Select",
      render: (r: Row) => <Checkbox label={<span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden" }}>{`Select ${r.name}`}</span>} checked={picked.includes(key(r))} onChange={(e) => setPicked(e.target.checked ? [...picked, key(r)] : picked.filter((k) => k !== key(r)))} />,
    },
    {
      id: "name", label: "Name", sortValue: (r: Row) => `${r.kind === "folder" ? 0 : 1}${r.name.toLowerCase()}`,
      render: (r: Row) => (
        <button type="button" onClick={() => (r.kind === "folder" ? go(r.id) : setPreview(r))} style={{ background: "none", border: 0, padding: 0, cursor: "pointer", font: "inherit", color: "var(--brand)", fontWeight: 700, textAlign: "left" }}>
          {r.kind === "folder" ? "📁 " : "📄 "}{r.name}
        </button>
      ),
    },
    { id: "created", label: "Created", sortValue: (r: Row) => r.createdAt?.getTime() ?? 0, render: (r: Row) => (r.createdAt ? fmtDateTime(r.createdAt) : "") },
    { id: "by", label: "Uploaded by", sortValue: (r: Row) => r.by, render: (r: Row) => r.by },
    { id: "size", label: "Size", sortValue: (r: Row) => r.size ?? -1, render: (r: Row) => (r.size == null ? r.detail : fmtSize(r.size)) },
    ...(data.isStaff ? [{ id: "status", label: "Status", render: (r: Row) => (r.kind === "file" ? (r.hidden ? <Pill color="info">Hidden</Pill> : <Pill color="success">Visible</Pill>) : null) }] : []),
    {
      id: "actions", label: "Actions",
      render: (r: Row) => (
        <KebabMenu label={`Manage ${r.name}`} items={[
          ...(r.kind === "file" ? [{ label: "Preview", onSelect: () => setPreview(r) }, { label: "Download", onSelect: () => download([r]) }] : []),
          ...(canEdit ? [
            { label: "Rename", onSelect: () => openDialog({ type: "rename", row: r }) },
            { label: "Move to…", onSelect: () => openDialog({ type: "move", row: r }) },
            ...(data.isStaff && r.kind === "file" && sectionId != null ? [{ label: r.hidden ? "Show to students" : "Hide from students", onSelect: () => { void act(setHiddenAction(sectionId, r.id, !r.hidden), r.hidden ? "Shown to students." : "Hidden from students."); } }] : []),
            { label: "Delete", onSelect: () => { void removeRows([r]); } },
          ] : []),
        ]} />
      ),
    },
  ];

  return (
    <>
      <Heading level="h1" margin="0 0 small">{sectionId == null ? "My Files" : "Files"}</Heading>
      <nav aria-label="Folder path" style={{ margin: "0 0 12px" }}>
        <button type="button" onClick={() => go(null)} style={{ background: "none", border: 0, padding: 0, cursor: "pointer", font: "inherit", color: "var(--brand)" }}>{sectionId == null ? "My Files" : "Course files"}</button>
        {data.path.map((f) => <span key={f.id}> / <button type="button" onClick={() => go(f.id)} style={{ background: "none", border: 0, padding: 0, cursor: "pointer", font: "inherit", color: "var(--brand)" }}>{f.name}</button></span>)}
      </nav>
      {data.used != null && (
        <div style={{ maxWidth: 360, margin: "0 0 16px" }}>
          <ProgressBar screenReaderLabel="Storage used" valueNow={data.used} valueMax={QUOTA} renderValue={() => <Text size="small">{fmtSize(data.used!)} of {fmtSize(QUOTA)} used</Text>} />
        </div>
      )}
      <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap", margin: "0 0 16px" }}>
        <div style={{ width: 280 }}><TextInput type="search" renderLabel={<ScreenReaderContent>Search for files</ScreenReaderContent>} placeholder="Search for files" value={q} onChange={(_e, v) => setQ(v)} /></div>
        {canEdit && <Button onClick={() => openDialog({ type: "folder" })}>+ Folder</Button>}
        {canEdit && <Button color="primary" onClick={() => upload.current?.click()}>+ Upload</Button>}
        <input ref={upload} type="file" multiple aria-label="Upload files" style={{ display: "none" }} onChange={(e) => void onUpload(e.target.files)} />
        {chosen.some((r) => r.kind === "file") && <Button onClick={() => download(chosen)}>Download</Button>}
        {canEdit && chosen.length > 0 && <Button onClick={() => void removeRows(chosen)}>Delete</Button>}
      </div>
      {rows.length
        ? <SortableTable caption="Files" columns={columns} rows={rows} rowKey={key} pageSize={50} />
        : <EmptyState title={q ? "No matches" : "This folder is empty"} message={q ? "Try a different name." : canEdit ? "Upload a file or add a folder." : "Nothing has been shared here yet."} />}

      <Modal open={dialog != null} onDismiss={() => setDialog(null)} label="Files" size="small" shouldCloseOnDocumentClick>
        <Modal.Header><Heading level="h2">{dialog?.type === "folder" ? "New folder" : dialog?.type === "rename" ? "Rename" : "Move to"}</Heading></Modal.Header>
        <Modal.Body>
          {dialog?.type === "move" ? (
            <SimpleSelect renderLabel="Folder" value={into} onChange={(_e, d) => setInto(String(d.value))}>
              <SimpleSelect.Option id="to-top" value="top">Top (no folder)</SimpleSelect.Option>
              {moveTargets.map((f) => <SimpleSelect.Option key={f.id} id={`to-${f.id}`} value={String(f.id)}>{folderLabel(f.id)}</SimpleSelect.Option>)}
            </SimpleSelect>
          ) : <TextInput layout="stacked" renderLabel="Name" value={text} onChange={(_e, v) => setText(v)} />}
          {error && <Text color="danger" as="p" role="alert">{error}</Text>}
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={() => setDialog(null)} margin="0 x-small 0 0">Cancel</Button>
          <Button color="primary" onClick={submitDialog}>Save</Button>
        </Modal.Footer>
      </Modal>

      <Modal open={preview != null} onDismiss={() => setPreview(null)} label={preview ? `Preview of ${preview.name}` : "Preview"} size="large" shouldCloseOnDocumentClick>
        <Modal.Header><Heading level="h2">{preview?.name}</Heading></Modal.Header>
        <Modal.Body>
          {preview && <Preview file={preview} />}
        </Modal.Body>
        <Modal.Footer>
          {preview && <Button onClick={() => download([preview])} margin="0 x-small 0 0">Download</Button>}
          <Button color="primary" onClick={() => setPreview(null)}>Close</Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}

function Preview({ file }: { file: Row }) {
  const url = `/files/${file.id}`;
  switch (previewKind(file.mime, file.name)) {
    case "pdf": return <PdfPreview url={url} />;
    // eslint-disable-next-line @next/next/no-img-element
    case "image": return <img src={url} alt={file.name} style={{ maxWidth: "100%", maxHeight: "70vh" }} />;
    case "video": return <video src={url} controls style={{ maxWidth: "100%", maxHeight: "70vh" }} />;
    case "audio": return <audio src={url} controls />;
    case "text": return <iframe sandbox="" src={url} title={`Preview of ${file.name}`} style={{ width: "100%", height: "60vh", border: "1px solid var(--border)" }} />;
    default: return <Text as="p">There is no preview for this kind of file. Use Download to open it.</Text>;
  }
}
