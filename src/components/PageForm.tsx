"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Checkbox, DateField, Heading, RichTextEditor, SimpleSelect, Text, TextInput } from "./ui";
import { savePageAction } from "@/actions/pages";
import { EDITORS } from "@/lib/pages";
import type { loadPageForm } from "@/data/pages";

type Data = Awaited<ReturnType<typeof loadPageForm>>;

// Create or edit a page. A student editing a page that lets students edit sees only the title and the text.
export default function PageForm({ data }: { data: Data }) {
  const router = useRouter();
  const [title, setTitle] = useState(data.title);
  const [body, setBody] = useState(data.bodyHtml);
  const [editableBy, setEditableBy] = useState(data.editableBy);
  const [published, setPublished] = useState(data.published);
  const [publishAt, setPublishAt] = useState(data.publishAt ? data.publishAt.toISOString() : "");
  const [front, setFront] = useState(data.frontPage);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const r = await savePageAction(data.sectionId, { id: data.id, title, bodyHtml: body, published: published || front, editableBy, publishAt: front ? "" : publishAt, frontPage: front }).finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    router.push(`/courses/${data.sectionId}/pages/${r.slug ?? data.slug}`);
  };

  return (
    <form onSubmit={(e) => e.preventDefault()} aria-label={data.id ? "Edit page" : "New page"} style={{ display: "grid", gap: 16, maxWidth: 820 }}>
      <Heading level="h1">{data.id ? "Edit Page" : "New Page"}</Heading>
      <TextInput layout="stacked" renderLabel="Page Title" value={title} onChange={(_e, v) => setTitle(v)} />
      <RichTextEditor label="Page content" value={body} onChange={setBody} sectionId={data.sectionId} />
      {data.isStaff && (
        <>
          <SimpleSelect renderLabel="Users allowed to edit this page" value={editableBy} onChange={(_e, d) => setEditableBy(String(d.value))}>
            {EDITORS.map(([k, label]) => <SimpleSelect.Option key={k} id={`by-${k}`} value={k}>{label}</SimpleSelect.Option>)}
          </SimpleSelect>
          <Checkbox label="Published" checked={published || front} disabled={front} onChange={(e) => setPublished(e.target.checked)} />
          <DateField label="Publish at (optional)" value={front ? "" : publishAt} onChange={setPublishAt} />
          <Checkbox label="Use as Front Page" checked={front} onChange={(e) => { setFront(e.target.checked); if (e.target.checked) { setPublished(true); setPublishAt(""); } }} />
        </>
      )}
      {error && <Text color="danger" as="p" role="alert">{error}</Text>}
      <div style={{ display: "flex", gap: 8 }}>
        <Button onClick={() => router.back()}>Cancel</Button>
        <Button color="primary" onClick={save} interaction={busy ? "disabled" : "enabled"}>Save</Button>
      </div>
    </form>
  );
}
