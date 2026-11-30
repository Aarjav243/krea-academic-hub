"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Checkbox, DateField, Heading, RichTextEditor, Text, TextInput } from "./ui";
import { editAnnouncementAction, postAnnouncementAction } from "@/actions/announcements";
import type { loadAnnouncementForm } from "@/data/announcements";

type Data = Awaited<ReturnType<typeof loadAnnouncementForm>>;

// New or edit announcement. "Post to" appears when the teacher has more than one section of this course.
export default function AnnouncementForm({ data }: { data: Data }) {
  const router = useRouter();
  const v = data.value;
  const [title, setTitle] = useState(v.title);
  const [body, setBody] = useState(v.bodyHtml);
  const [postAt, setPostAt] = useState(v.postAt ? v.postAt.toISOString() : "");
  const [until, setUntil] = useState(v.availableUntil ? v.availableUntil.toISOString() : "");
  const [comments, setComments] = useState(v.commentsOn);
  const [targets, setTargets] = useState<number[]>([data.sectionId]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const back = `/courses/${data.sectionId}/announcements`;

  const save = async () => {
    setBusy(true);
    const payload = { sectionIds: targets, title, bodyHtml: body, postAt, availableUntil: until, commentsOn: comments };
    const r = await (data.id ? editAnnouncementAction(data.sectionId, data.id, payload) : postAnnouncementAction(data.sectionId, payload)).finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    router.push(data.id ? `${back}/${data.id}` : back);
  };

  return (
    <form onSubmit={(e) => e.preventDefault()} aria-label={data.id ? "Edit announcement" : "New announcement"} style={{ display: "grid", gap: 16, maxWidth: 820 }}>
      <Heading level="h1">{data.id ? "Edit Announcement" : "New Announcement"}</Heading>
      <TextInput layout="stacked" renderLabel="Topic Title" value={title} onChange={(_e, x) => setTitle(x)} />
      <RichTextEditor label="Announcement" value={body} onChange={setBody} sectionId={data.sectionId} />
      {!data.id && data.sections.length > 1 && (
        <fieldset style={{ border: "1px solid var(--border)", padding: 12 }}>
          <legend><Text weight="bold">Post to</Text></legend>
          {data.sections.map((s) => (
            <div key={s.id}>
              <Checkbox label={s.code} checked={targets.includes(s.id)} disabled={s.id === data.sectionId}
                onChange={(e) => setTargets(e.target.checked ? [...targets, s.id] : targets.filter((t) => t !== s.id))} />
            </div>
          ))}
        </fieldset>
      )}
      <DateField label="Delay posting until (optional)" value={postAt} onChange={setPostAt} />
      <DateField label="Available until (optional)" value={until} onChange={setUntil} />
      <Checkbox label="Allow users to comment" checked={comments} onChange={(e) => setComments(e.target.checked)} />
      {error && <Text color="danger" as="p" role="alert">{error}</Text>}
      <div style={{ display: "flex", gap: 8 }}>
        <Button onClick={() => router.push(back)}>Cancel</Button>
        <Button color="primary" onClick={save} interaction={busy ? "disabled" : "enabled"}>{data.id ? "Save" : "Post"}</Button>
      </div>
    </form>
  );
}
