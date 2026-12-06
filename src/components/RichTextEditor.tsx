"use client";

import { useState } from "react";
import { Video } from "./videoNode";
import { myStudioAction } from "@/actions/studio";
import { uploadFilesAction } from "@/actions/files";
import { addUploads } from "@/lib/upload-client";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Image from "@tiptap/extension-image";
import CharacterCount from "@tiptap/extension-character-count";
import { TableKit } from "@tiptap/extension-table";
import {
  Button, Heading, IconTextCenteredLine, IconTextRightLine, IconTextLeftLine, IconBoldLine, IconButton, IconBulletListLine, IconCodeLine, IconDocumentLine, IconImageLine, IconItalicLine, IconLinkLine, IconNumberedListLine, IconRedoLine, IconTableLine, IconUnderlineLine, IconUndoLine, Menu, Modal, Tabs, TextArea, TextInput,
} from "@instructure/ui";

// sectionId: the course this text belongs to. When set (teacher forms), the Document button uploads a file to that course's Files.
type Props = { value: string; onChange: (html: string) => void; label: string; sectionId?: number };

const MAX_INLINE_IMAGE = 1024 * 1024; // a picture is kept inside the page text, so it must stay small (the server caps a whole body, see text-limits.ts)

// Looks like the Canvas rich content editor: menubar, toolbar, then a status line with the word count and an HTML switch.
export default function RichTextEditor({ value, onChange, label, sectionId }: Props) {
  const [htmlView, setHtmlView] = useState(false);
  const [dialog, setDialog] = useState<"link" | "image" | "media" | "doc" | null>(null);
  const [doc, setDoc] = useState<File | null>(null);
  const [docMsg, setDocMsg] = useState("");
  const [recordings, setRecordings] = useState<{ id: number; title: string; fileId: number }[] | null>(null);
  const [linkText, setLinkText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [imageAlt, setImageAlt] = useState("");
  const [imageTab, setImageTab] = useState("upload");
  const [imageMsg, setImageMsg] = useState("");
  const editor = useEditor({
    immediatelyRender: false, // avoids a server/browser mismatch
    extensions: [StarterKit, TextAlign.configure({ types: ["heading", "paragraph"] }), Image, Video, CharacterCount, TableKit],
    content: value,
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
    editorProps: { attributes: { "aria-label": label, style: "min-height: 180px; padding: 12px; outline: none" } },
  });
  const words = useEditorState({ editor, selector: (s) => s.editor?.storage.characterCount.words() ?? 0 });
  if (!editor) return null;

  const setLink = () => {
    const { from, to } = editor.state.selection;
    setLinkText(editor.state.doc.textBetween(from, to));
    setLinkUrl(editor.getAttributes("link").href ?? "");
    setDialog("link");
  };
  const addImage = () => { setImageUrl(""); setImageAlt(""); setImageMsg(""); setDialog("image"); };
  const insertLink = () => {
    const chain = editor.chain().focus();
    if (linkText) chain.insertContent({ type: "text", text: linkText, marks: [{ type: "link", attrs: { href: linkUrl } }] }).run();
    else chain.extendMarkRange("link").setLink({ href: linkUrl }).run();
    setDialog(null);
  };
  const insertImage = () => { editor.chain().focus().setImage({ src: imageUrl, alt: imageAlt }).run(); setDialog(null); };
  // Uploaded pictures are kept inside the page text as data. ponytail: fine for the demo; real file storage comes with the Files section.
  const readFile = (f?: File) => {
    if (!f) return;
    setImageMsg(f.size > MAX_INLINE_IMAGE ? "That picture is over 1 MB. Make it smaller, or put it in Files and use its web address." : "");
    if (f.size > MAX_INLINE_IMAGE) { setImageUrl(""); return; }
    const r = new FileReader(); r.onload = () => { setImageUrl(String(r.result)); setImageAlt(f.name); }; r.readAsDataURL(f);
  };
  const addMedia = () => { setRecordings(null); setDialog("media"); myStudioAction().then(setRecordings, () => setRecordings([])); };
  const insertMedia = (fileId: number) => { editor.chain().focus().setVideo(`/files/${fileId}`).run(); setDialog(null); };
  const addDoc = () => { setDoc(null); setDocMsg(""); setDialog("doc"); };
  // Uploads the file to the course Files (shown there, so the class can open it) and puts a link to it in the text.
  const insertDoc = async () => {
    if (!doc || sectionId == null) return;
    setDocMsg("Uploading…");
    const form = new FormData();
    const s = await addUploads(form, [doc]);
    if (s.error) return setDocMsg(s.error);
    const r = await uploadFilesAction(sectionId, form);
    if (r.error || !r.files?.length) return setDocMsg(r.error ?? "Could not upload.");
    const f = r.files[0];
    editor.chain().focus().insertContent([{ type: "text", text: f.name, marks: [{ type: "link", attrs: { href: `/files/${f.id}`, target: "_blank" } }] }, { type: "text", text: " " }]).run();
    setDialog(null);
  };
  const addTable = () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  const run = (f: (c: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>) => () => f(editor.chain().focus()).run();

  const menu = (name: string, items: [string, () => void][]) => (
    <Menu key={name} trigger={<button type="button" style={{ font: "inherit", fontSize: 14, background: "none", border: 0, padding: "4px 10px", cursor: "pointer" }}>{name}</button>}>
      {items.map(([t, fn]) => <Menu.Item key={t} onSelect={fn}>{t}</Menu.Item>)}
    </Menu>
  );
  const tool = (name: string, icon: React.ReactNode, fn: () => void) => (
    <IconButton key={name} size="small" withBackground={false} withBorder={false} screenReaderLabel={name} onClick={fn}>{icon}</IconButton>
  );

  return (
    <div style={{ border: "1px solid #8B969E", borderRadius: 3 }}>
      <div style={{ borderBottom: "1px solid var(--border)", padding: "2px 4px" }}>
        {menu("Edit", [["Undo", run((c) => c.undo())], ["Redo", run((c) => c.redo())]])}
        {menu("View", [[htmlView ? "Visual editor" : "HTML editor", () => setHtmlView(!htmlView)]])}
        {menu("Insert", [["Link", setLink], ["Image", addImage], ...(sectionId != null ? [["Document", addDoc] as [string, () => void]] : []), ["Media", addMedia], ["Table", addTable]])}
        {menu("Format", [["Bold", run((c) => c.toggleBold())], ["Italic", run((c) => c.toggleItalic())], ["Underline", run((c) => c.toggleUnderline())], ["Heading 2", run((c) => c.toggleHeading({ level: 2 }))], ["Paragraph", run((c) => c.setParagraph())]])}
        {menu("Table", [["Add row", run((c) => c.addRowAfter())], ["Add column", run((c) => c.addColumnAfter())], ["Delete table", run((c) => c.deleteTable())]])}
      </div>
      <div style={{ borderBottom: "1px solid var(--border)", padding: "2px 4px" }}>
        {tool("Bold", <IconBoldLine />, run((c) => c.toggleBold()))}
        {tool("Italic", <IconItalicLine />, run((c) => c.toggleItalic()))}
        {tool("Underline", <IconUnderlineLine />, run((c) => c.toggleUnderline()))}
        {tool("Bulleted list", <IconBulletListLine />, run((c) => c.toggleBulletList()))}
        {tool("Numbered list", <IconNumberedListLine />, run((c) => c.toggleOrderedList()))}
        {tool("Align left", <IconTextLeftLine />, run((c) => c.setTextAlign("left")))}
        {tool("Align center", <IconTextCenteredLine />, run((c) => c.setTextAlign("center")))}
        {tool("Align right", <IconTextRightLine />, run((c) => c.setTextAlign("right")))}
        {tool("Link", <IconLinkLine />, setLink)}
        {tool("Image", <IconImageLine />, addImage)}
        {sectionId != null && tool("Document", <IconDocumentLine />, addDoc)}
        {tool("Table", <IconTableLine />, addTable)}
        {tool("Code", <IconCodeLine />, run((c) => c.toggleCode()))}
        {tool("Undo", <IconUndoLine />, run((c) => c.undo()))}
        {tool("Redo", <IconRedoLine />, run((c) => c.redo()))}
      </div>
      {htmlView ? (
        <TextArea label="HTML" messages={[]} height="180px" value={editor.getHTML()} onChange={(e) => { editor.commands.setContent(e.target.value); onChange(editor.getHTML()); }} />
      ) : (
        <EditorContent editor={editor} />
      )}
      <div style={{ borderTop: "1px solid var(--border)", padding: "4px 8px", display: "flex", justifyContent: "flex-end", gap: 16, fontSize: 13 }}>
        <span>{words} words</span>
        <button type="button" onClick={() => setHtmlView(!htmlView)} style={{ font: "inherit", background: "none", border: 0, color: "var(--brand)", cursor: "pointer" }}>{htmlView ? "Visual" : "</>"}</button>
      </div>
      <Modal open={dialog === "link"} onDismiss={() => setDialog(null)} label="Insert Link" size="small" shouldCloseOnDocumentClick>
        <Modal.Header><Heading level="h2">Insert Link</Heading></Modal.Header>
        <Modal.Body>
          <TextInput layout="stacked" display="block" renderLabel="Text to display" value={linkText} onChange={(_e, v) => setLinkText(v)} />
          <div style={{ height: 12 }} />
          <TextInput layout="stacked" display="block" renderLabel="Link" placeholder="https://" value={linkUrl} onChange={(_e, v) => setLinkUrl(v)} />
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={() => setDialog(null)} margin="0 x-small 0 0">Cancel</Button>
          <Button color="primary" interaction={linkUrl ? "enabled" : "disabled"} onClick={insertLink}>Done</Button>
        </Modal.Footer>
      </Modal>
      <Modal open={dialog === "doc"} onDismiss={() => setDialog(null)} label="Upload Document" size="small" shouldCloseOnDocumentClick>
        <Modal.Header><Heading level="h2">Upload Document</Heading></Modal.Header>
        <Modal.Body>
          <p style={{ marginTop: 0 }}>Slides, Word, PDF or any other file (up to 200 MB). It is saved in the course Files and linked here.</p>
          <input type="file" aria-label="Choose a document" onChange={(e) => { setDoc(e.target.files?.[0] ?? null); setDocMsg(""); }} />
          {docMsg && <p role="status">{docMsg}</p>}
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={() => setDialog(null)} margin="0 x-small 0 0">Cancel</Button>
          <Button color="primary" interaction={doc && docMsg !== "Uploading…" ? "enabled" : "disabled"} onClick={insertDoc}>Upload</Button>
        </Modal.Footer>
      </Modal>
      <Modal open={dialog === "media"} onDismiss={() => setDialog(null)} label="Insert Media" size="small" shouldCloseOnDocumentClick>
        <Modal.Header><Heading level="h2">Insert Media</Heading></Modal.Header>
        <Modal.Body>
          {recordings === null ? <p>Loading your recordings…</p> : recordings.length ? (
            <ul aria-label="Studio recordings" style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {recordings.map((m) => <li key={m.id} style={{ padding: "4px 0" }}><Button onClick={() => insertMedia(m.fileId)}>{m.title}</Button></li>)}
            </ul>
          ) : <p>You have no Studio recordings yet. Record one on a course&apos;s Studio page.</p>}
        </Modal.Body>
        <Modal.Footer><Button onClick={() => setDialog(null)}>Cancel</Button></Modal.Footer>
      </Modal>
      <Modal open={dialog === "image"} onDismiss={() => setDialog(null)} label="Upload Image" size="small" shouldCloseOnDocumentClick>
        <Modal.Header><Heading level="h2">Upload Image</Heading></Modal.Header>
        <Modal.Body>
          <Tabs onRequestTabChange={(_e, d) => setImageTab(String(d.id))}>
            <Tabs.Panel id="upload" renderTitle="Computer" isSelected={imageTab === "upload"}>
              <input type="file" accept="image/*" aria-label="Choose an image" onChange={(e) => readFile(e.target.files?.[0])} />
              {imageMsg && <p role="alert" style={{ color: "#b00020" }}>{imageMsg}</p>}
            </Tabs.Panel>
            <Tabs.Panel id="url" renderTitle="URL" isSelected={imageTab === "url"}>
              <TextInput layout="stacked" display="block" renderLabel="Image URL" placeholder="https://" value={imageUrl.startsWith("data:") ? "" : imageUrl} onChange={(_e, v) => setImageUrl(v)} />
            </Tabs.Panel>
          </Tabs>
          <div style={{ height: 12 }} />
          <TextInput layout="stacked" display="block" renderLabel="Alt text" value={imageAlt} onChange={(_e, v) => setImageAlt(v)} />
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={() => setDialog(null)} margin="0 x-small 0 0">Cancel</Button>
          <Button color="primary" interaction={imageUrl ? "enabled" : "disabled"} onClick={insertImage}>Submit</Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}
