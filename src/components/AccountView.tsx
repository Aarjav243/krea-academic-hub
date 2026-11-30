"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button, Checkbox, DateField, EmptyState, Heading, RichTextEditor, SimpleSelect, SortableTable, Text, TextArea, TextInput, useToast } from "./ui";
import { importSharedAction, postGlobalAction, removeGlobalAction, removeSharedAction, saveNoticesAction, saveProfileAction } from "@/actions/account";
import { cleanHtml } from "@/lib/sanitize";
import { fakeQr } from "@/lib/account";
import type { loadGlobalAnnouncements, loadHistory, loadNoticeSettings, loadProfile, loadQr, loadShared } from "@/data/account";

const TABS = [
  { href: "/account/profile", label: "Profile" },
  { href: "/account/notifications", label: "Notifications" },
  { href: "/account/shared", label: "Shared Content" },
  { href: "/account/qr", label: "QR for login" },
  { href: "/account/history", label: "History" },
];

// Sub-navigation shared by the Account pages.
export function AccountTabs({ title }: { title: string }) {
  const path = usePathname();
  return (
    <>
      <Heading level="h1" margin="0 0 small">{title}</Heading>
      <nav aria-label="Account sections" style={{ display: "flex", gap: 24, borderBottom: "1px solid var(--border)", margin: "0 0 24px", flexWrap: "wrap" }}>
        {TABS.map((t) => {
          const on = path.startsWith(t.href);
          return <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} style={{ padding: "8px 0", textDecoration: "none", color: "inherit", fontWeight: on ? 700 : 400, borderBottom: on ? "3px solid #0374B5" : "3px solid transparent" }}>{t.label}</Link>;
        })}
      </nav>
    </>
  );
}

export function ProfileView({ data }: { data: Awaited<ReturnType<typeof loadProfile>> }) {
  const toast = useToast();
  const [pronouns, setPronouns] = useState(data.pronouns);
  const [bio, setBio] = useState(data.bio);
  const [links, setLinks] = useState([...data.links, ...Array.from({ length: 5 - data.links.length }, () => ({ title: "", url: "" }))]);
  const [error, setError] = useState("");
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await saveProfileAction({ pronouns, bio, links });
    if (r.error) return setError(r.error);
    setError("");
    toast("Profile saved.");
  };
  return (
    <form onSubmit={save} aria-label="Profile" style={{ display: "grid", gap: 16, maxWidth: 560 }}>
      <div><Text weight="bold">{data.name}</Text><div><Text color="secondary">{data.email}</Text></div></div>
      <TextInput renderLabel="Pronouns" value={pronouns} onChange={(_e, v) => setPronouns(v)} />
      <TextArea label="Bio" value={bio} onChange={(e) => setBio(e.target.value)} height="8rem" />
      <fieldset style={{ border: "1px solid var(--border)", padding: 12, display: "grid", gap: 8 }}>
        <legend><Text weight="bold">Links (web addresses starting with http)</Text></legend>
        {links.map((l, i) => (
          <div key={i} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <TextInput renderLabel={`Link ${i + 1} title`} value={l.title} onChange={(_e, v) => setLinks(links.map((x, j) => (j === i ? { ...x, title: v } : x)))} />
            <TextInput renderLabel={`Link ${i + 1} address`} value={l.url} width="20rem" onChange={(_e, v) => setLinks(links.map((x, j) => (j === i ? { ...x, url: v } : x)))} />
          </div>
        ))}
      </fieldset>
      {error && <Text color="danger">{error}</Text>}
      <div><Button type="submit" color="primary">Save profile</Button></div>
    </form>
  );
}

export function NoticesView({ kinds }: { kinds: Awaited<ReturnType<typeof loadNoticeSettings>> }) {
  const toast = useToast();
  const [on, setOn] = useState(() => new Set(kinds.filter((k) => k.on).map((k) => k.kind)));
  const flip = async (kind: string) => {
    const next = new Set(on);
    if (next.has(kind)) next.delete(kind); else next.add(kind);
    setOn(next);
    const before = on;
    const r = await saveNoticesAction(kinds.filter((k) => !next.has(k.kind)).map((k) => k.kind)).catch(() => ({ error: "Could not save. Try again." }));
    if (r.error) setOn(before); // put the switch back when the save failed
    toast(r.error ?? "Saved.", r.error ? "error" : "success");
  };
  return (
    <>
      <Text as="p">Choose which notices reach the bell. Notices only appear inside this site: nothing is sent by email, text or push.</Text>
      <table style={{ borderCollapse: "collapse", minWidth: 420 }}>
        <caption style={{ textAlign: "left", position: "absolute", left: -9999 }}>Notification settings</caption>
        <thead><tr><th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid var(--border)" }}>Notice</th><th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid var(--border)" }}>On</th></tr></thead>
        <tbody>
          {kinds.map((k) => (
            <tr key={k.kind}>
              <td style={{ padding: 8, borderBottom: "1px solid var(--row)" }}>{k.label}</td>
              <td style={{ padding: 8, borderBottom: "1px solid var(--row)" }}><Checkbox variant="toggle" size="small" label={<span style={{ position: "absolute", left: -9999 }}>{k.label}</span>} checked={on.has(k.kind)} onChange={() => flip(k.kind)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export function SharedView({ data }: { data: Awaited<ReturnType<typeof loadShared>> }) {
  const toast = useToast();
  const [pick, setPick] = useState<Record<number, string>>({});
  const done = async (p: Promise<{ error?: string }>, ok: string) => { const r = await p; toast(r.error ?? ok, r.error ? "error" : "success"); };
  if (!data.items.length) return <EmptyState title="Nothing shared with you" message="When a teacher uses Send To on a module item, it appears here." />;
  return (
    <ul aria-label="Shared content" style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 12 }}>
      {data.items.map((i) => {
        const to = pick[i.id] ?? String(data.courses[0]?.sectionId ?? "");
        return (
          <li key={i.id} style={{ border: "1px solid var(--border)", borderRadius: 4, padding: 12, display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <Text weight="bold">{i.title}</Text> <Text size="small" color="secondary">({i.type})</Text>
              <div><Text size="small" color="secondary">From {i.from} · {i.when}</Text></div>
            </div>
            <Link href={i.preview}>Preview</Link>
            {data.courses.length > 0 && (
              <>
                <SimpleSelect renderLabel="Import into" value={to} width="18rem" onChange={(_e, d) => setPick({ ...pick, [i.id]: String(d.value) })}>
                  {data.courses.map((c) => <SimpleSelect.Option key={c.sectionId} id={`c-${i.id}-${c.sectionId}`} value={String(c.sectionId)}>{c.name}</SimpleSelect.Option>)}
                </SimpleSelect>
                <Button onClick={() => done(importSharedAction(i.id, Number(to)), "Imported as an unpublished module.")}>Import</Button>
              </>
            )}
            <Button onClick={() => done(removeSharedAction(i.id), "Removed.")}>Remove</Button>
          </li>
        );
      })}
    </ul>
  );
}

// A made-up picture. It is not a real code and signs nobody in.
export function QrView({ data }: { data: Awaited<ReturnType<typeof loadQr>> }) {
  const grid = fakeQr(data.id);
  const size = 8;
  return (
    <div style={{ maxWidth: 420 }}>
      <Text as="p">On the real Canvas, a code like this lets you sign in on a phone. Here it is a picture only.</Text>
      <svg role="img" aria-label="Demo QR picture, not a real code" width={grid.length * size + 16} height={grid.length * size + 16} style={{ border: "1px solid var(--border)", background: "#fff", display: "block" }}>
        {grid.flatMap((row, r) => row.map((on, c) => (on ? <rect key={`${r}-${c}`} x={8 + c * size} y={8 + r * size} width={size} height={size} fill="#000" /> : null)))}
      </svg>
      <Text as="p" size="small" color="secondary">Demo only. Not a real QR code and it cannot sign anyone in. Made for {data.name}.</Text>
    </div>
  );
}

const TYPE_LABEL: Record<string, string> = { attendance: "Attendance", grade: "Grade", final_grade: "Final grade", enrollment: "Enrolment" };

export function HistoryView({ rows }: { rows: Awaited<ReturnType<typeof loadHistory>> }) {
  if (!rows.length) return <EmptyState title="No changes yet" message="Changes you make, and changes made to your own records, are listed here." />;
  return (
    <SortableTable caption="History" rows={rows} rowKey={(r) => r.id} pageSize={25} columns={[
      { id: "when", label: "When", render: (r) => r.when },
      { id: "by", label: "Changed by", render: (r) => r.by },
      { id: "about", label: "About", render: (r) => r.about },
      { id: "course", label: "Course", render: (r) => r.course },
      { id: "type", label: "Record", render: (r) => TYPE_LABEL[r.type] ?? r.type },
      { id: "change", label: "Change", render: (r) => `${r.from || "(none)"} → ${r.to}` },
      { id: "reason", label: "Reason", render: (r) => r.reason },
    ]} />
  );
}

export function GlobalAnnouncementsView({ data }: { data: Awaited<ReturnType<typeof loadGlobalAnnouncements>> }) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [postAt, setPostAt] = useState("");
  const [until, setUntil] = useState("");
  const post = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await postGlobalAction({ title, body, postAt, until });
    toast(r.error ?? "Posted. It shows on every dashboard while it is current.", r.error ? "error" : "success");
    if (!r.error) { setTitle(""); setBody(""); setPostAt(""); setUntil(""); }
  };
  return (
    <>
      <Heading level="h1" margin="0 0 small">Global Announcements</Heading>
      <Text as="p">Shown to everyone at the top of the dashboard while current.</Text>
      <form onSubmit={post} aria-label="New global announcement" style={{ display: "grid", gap: 12, maxWidth: 640, margin: "0 0 24px" }}>
        <TextInput renderLabel="Title" value={title} onChange={(_e, v) => setTitle(v)} />
        <RichTextEditor label="Message" value={body} onChange={setBody} />
        <DateField label="Show from (optional, default now)" value={postAt} onChange={setPostAt} />
        <DateField label="Show until (optional)" value={until} onChange={setUntil} />
        <div><Button type="submit" color="primary">Post announcement</Button></div>
      </form>
      {data.items.length === 0 ? <EmptyState title="No global announcements" message="Post one above." /> : (
        <ul aria-label="Global announcements" style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 12 }}>
          {data.items.map((g) => (
            <li key={g.id} style={{ border: "1px solid var(--border)", borderRadius: 4, padding: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <Text weight="bold">{g.title}</Text>
                <Button size="small" onClick={async () => { const r = await removeGlobalAction(g.id); toast(r.error ?? "Removed.", r.error ? "error" : "success"); }}>Remove</Button>
              </div>
              <Text size="small" color="secondary">{g.showing ? "Showing now" : "Not showing"} · from {g.from}{g.until ? ` until ${g.until}` : ""}</Text>
              <div className="rich-text" dangerouslySetInnerHTML={{ __html: cleanHtml(g.body) }} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
