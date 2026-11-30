"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconAnnouncementLine } from "@instructure/ui";
import { Button, Heading, KebabMenu, Modal, Text, TextInput, useToast } from "./ui";
import DashboardWidgets from "./DashboardWidgets";
import { moveCardAction, saveCardAction } from "@/actions/account";
import { setPublishedAction } from "@/actions/course-settings";
import { CARD_COLORS } from "@/lib/cards";
import { cleanHtml } from "@/lib/sanitize";
import type { loadDashboard } from "@/data/dashboard";

type Data = Awaited<ReturnType<typeof loadDashboard>>;
const COLOR_NAMES = ["Blue", "Green", "Plum", "Red", "Purple", "Teal"];

const Empty = ({ children }: { children: string }) => <p className="py-2 text-sm text-muted">{children}</p>;

// The dashboard: a greeting, a Dashboard / Courses switch, then the widgets (or the course cards).
export default function DashboardView({ data, view }: { data: Data; view: "widgets" | "cards" }) {
  const tab = (on: boolean) => `k-focus -mb-px border-b-2 px-4 py-2 text-sm font-semibold no-underline ${on ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"}`;
  return (
    <div className="min-h-full bg-soft px-6 py-6 lg:px-8">
      <div className="mx-auto max-w-[1320px]">
        <header className="mb-6">
          <h1 className="text-3xl font-bold text-ink">Hello, {data.name.replace(/^(Dr|Prof)\.?\s+/, "").split(" ")[0]}!</h1>
          <nav aria-label="Dashboard views" className="mt-4 flex gap-2 border-b border-line">
            <Link href="/" aria-current={view === "widgets" ? "page" : undefined} className={tab(view === "widgets")}>Dashboard</Link>
            <Link href="/?view=cards" aria-current={view === "cards" ? "page" : undefined} className={tab(view === "cards")}>Courses</Link>
          </nav>
        </header>
        {data.global.map((g) => (
          <section key={g.id} aria-label={`Global announcement: ${g.title}`} className="k-card mb-6 flex gap-4 p-5" style={{ borderLeft: "4px solid var(--brand)" }}>
            <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand"><IconAnnouncementLine /></span>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-ink">{g.title}</h2>
              <div className="rich-text mt-1 text-ink" dangerouslySetInnerHTML={{ __html: cleanHtml(g.body) }} />
            </div>
          </section>
        ))}
        {view === "cards" ? <Cards data={data} /> : <DashboardWidgets data={data} />}
      </div>
    </div>
  );
}

type Card = Data["cards"][number];

// The old card view. A teacher's courses are split into Published and Unpublished (with a Publish button); a student sees published ones only.
function Cards({ data }: { data: Data }) {
  const [editing, setEditing] = useState<Card | null>(null);
  if (!data.cards.length) return <Empty>You are not in any course this term.</Empty>;
  const staff = data.cards.some((c) => c.role !== "STUDENT");
  const lists = staff
    ? [["Published Courses", data.cards.filter((c) => c.published)], ["Unpublished Courses", data.cards.filter((c) => !c.published)]] as const
    : [["", data.cards]] as const;
  return (
    <>
      {lists.filter(([, list]) => list.length).map(([title, list]) => (
        <section key={title} aria-label={title || "Courses"} className="mb-8">
          {title && <h2 className="mb-3 text-lg font-bold text-ink">{title}</h2>}
          <ul aria-label={title ? `${title} cards` : "Courses"} className="grid list-none gap-5 p-0" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
            {list.map((c) => <CourseCard key={c.sectionId} c={c} shown={list.map((x) => x.sectionId)} onEdit={() => setEditing(c)} />)}
          </ul>
        </section>
      ))}
      <CustomiseModal card={editing} onClose={() => setEditing(null)} />
    </>
  );
}

function CourseCard({ c, shown, onEdit }: { c: Card; shown: number[]; onEdit: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const act = async (p: Promise<{ error?: string }>, ok?: string) => {
    const r = await p;
    if (r.error) toast(r.error, "error");
    else { if (ok) toast(ok); router.refresh(); }
  };
  return (
    <li className="k-card relative overflow-hidden transition-shadow hover:shadow-md">
      <Link href={`/courses/${c.sectionId}`} className="k-focus block text-inherit no-underline">
        <div className="h-28" style={{ background: `linear-gradient(135deg, ${c.color}, ${c.color}CC)` }} />
        <div className="p-4">
          <span className="font-bold text-brand">{c.nickname || c.name}</span>
          {c.nickname && <p className="text-sm text-ink">{c.name}</p>}
          <p className="mt-1 text-xs text-muted">{c.code} · {c.term}</p>
        </div>
      </Link>
      <div className="absolute right-2 top-2 rounded-md bg-card/90">
        <KebabMenu label={`Card options for ${c.nickname || c.name}`} items={[
          { label: "Customise", onSelect: onEdit },
          { label: "Move earlier", onSelect: () => { void act(moveCardAction(shown, c.sectionId, "up")); } },
          { label: "Move later", onSelect: () => { void act(moveCardAction(shown, c.sectionId, "down")); } },
        ]} />
      </div>
      {!c.published && c.role !== "STUDENT" && (
        <div className="px-4 pb-4">
          <button type="button" className="k-btn" onClick={() => act(setPublishedAction(c.sectionId, true), "Course published.")}>Publish</button>
        </div>
      )}
    </li>
  );
}

// Colour and nickname for one card. A blank nickname and "Default" colour clear the choice.
function CustomiseModal({ card, onClose }: { card: Card | null; onClose: () => void }) {
  return (
    <Modal open={card != null} onDismiss={onClose} label="Customise course card" size="small" shouldCloseOnDocumentClick>
      {card && <CustomiseForm key={card.sectionId} card={card} onClose={onClose} />}
    </Modal>
  );
}

function CustomiseForm({ card, onClose }: { card: Card; onClose: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const [nickname, setNickname] = useState(card.nickname);
  const [color, setColor] = useState(card.customColor);
  const [error, setError] = useState("");
  const save = async () => {
    const r = await saveCardAction(card.sectionId, color, nickname);
    if (r.error) return setError(r.error);
    toast("Card saved.");
    onClose();
    router.refresh();
  };
  return (
    <>
      <Modal.Header><Heading level="h2">Customise {card.name}</Heading></Modal.Header>
      <Modal.Body>
        <TextInput layout="stacked" renderLabel="Nickname" value={nickname} onChange={(_e, v) => setNickname(v)} />
        <fieldset style={{ border: 0, padding: 0, margin: "16px 0 0" }}>
          <legend><Text weight="bold">Colour</Text></legend>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Button size="small" aria-pressed={color === ""} onClick={() => setColor("")}>Default</Button>
            {CARD_COLORS.map((hex, i) => (
              <button key={hex} type="button" aria-label={COLOR_NAMES[i]} aria-pressed={color === hex} onClick={() => setColor(hex)} style={{ width: 32, height: 32, borderRadius: 4, background: hex, border: color === hex ? "3px solid #000" : "1px solid var(--border)", cursor: "pointer" }} />
            ))}
          </div>
        </fieldset>
        {error && <Text color="danger" as="p" role="alert">{error}</Text>}
      </Modal.Body>
      <Modal.Footer>
        <Button onClick={onClose} margin="0 x-small 0 0">Cancel</Button>
        <Button color="primary" onClick={save}>Save</Button>
      </Modal.Footer>
    </>
  );
}
