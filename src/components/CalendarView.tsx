"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconAddLine, IconArrowOpenEndLine, IconArrowOpenStartLine, IconAssignmentLine } from "@instructure/ui";
import { Button, DateField, Heading, Modal, SimpleSelect, Text, TextInput } from "./ui";
import { createEventAction, deleteEventAction, editEventAction } from "@/actions/calendar";
import type { loadCalendar } from "@/data/calendar";
import { CAL_COLOURS, dayKey, layoutDay, shiftAnchor, type CalItem, type CalView } from "@/lib/calendar";
import { fmtDate, fmtShortDate, fmtTime, isoDay } from "@/lib/format";

type Data = Awaited<ReturnType<typeof loadCalendar>>;
type Form = { id: number | null; sectionId: number | null; title: string; details: string; startsAt: string; endsAt: string; location: string };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const VIEWS: { id: CalView; label: string }[] = [{ id: "month", label: "Month" }, { id: "week", label: "Week" }, { id: "agenda", label: "Agenda" }];
const HOUR_PX = 56;
const WEEKDAYS =["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Month grid, week list or agenda for the signed-in person: class sessions, due dates and events, with a CALENDARS list to show or hide each course.
export default function CalendarView({ data }: { data: Data }) {
  const router = useRouter();
  const [hidden, setHidden] = useState<string[]>([]);
  const [open, setOpen] = useState<CalItem | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // calendar key: "mine" for personal events, else the section id; colours follow the list order
  const cals = [{ key: "mine", label: "My calendar", sectionId: null as number | null }, ...data.courses.map((c) => ({ key: String(c.sectionId), label: c.code, sectionId: c.sectionId as number | null }))];
  const keyOf = (i: CalItem) => (i.sectionId == null ? "mine" : String(i.sectionId));
  const colour = (i: CalItem) => CAL_COLOURS[Math.max(0, cals.findIndex((c) => c.key === keyOf(i))) % CAL_COLOURS.length];
  const shown = data.items.filter((i) => !hidden.includes(keyOf(i)));

  const go = (view: CalView, date: Date) => router.push(`/calendar?view=${view}&date=${isoDay(date)}`);
  const title = data.view === "month" ? `${MONTHS[data.anchor.getUTCMonth()]} ${data.anchor.getUTCFullYear()}` : `${fmtShortDate(data.start)} – ${fmtShortDate(new Date(data.end.getTime() - 86_400_000))}`;

  const blank = (day: Date | null): Form => ({ id: null, sectionId: null, title: "", details: "", startsAt: day ? new Date(day.getTime() + 9 * 3_600_000).toISOString() : "", endsAt: "", location: "" });
  const edit = (i: CalItem) => {
    setOpen(null);
    setForm({ id: Number(i.key.split("-")[1]), sectionId: i.sectionId, title: i.title, details: i.details ?? "", startsAt: i.startsAt!.toISOString(), endsAt: i.endsAt?.toISOString() ?? "", location: i.location ?? "" });
  };
  const save = async () => {
    if (!form) return;
    setBusy(true);
    const input = { sectionId: form.sectionId, title: form.title, details: form.details, startsAt: form.startsAt, endsAt: form.endsAt, location: form.location };
    const r = await (form.id ? editEventAction(form.id, input) : createEventAction(input)).finally(() => setBusy(false));
    if (r.error) return setError(r.error);
    setForm(null);
    router.refresh();
  };
  const remove = async (i: CalItem) => {
    const r = await deleteEventAction(Number(i.key.split("-")[1]));
    if (r.error) return setError(r.error);
    setOpen(null);
    router.refresh();
  };

  const pick = (i: CalItem) => { setError(""); setOpen(i); };
  const tint = (i: CalItem) => `${colour(i)}1F`; // the course colour at 12%

  // a small pill for the month grid
  const chip = (i: CalItem) => (
    <button key={i.key} type="button" onClick={() => pick(i)} title={i.title}
      className="k-focus flex w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-xs font-medium text-ink hover:brightness-95" style={{ background: tint(i) }}>
      {i.kind === "assignment"
        ? <span aria-hidden className="shrink-0" style={{ color: colour(i) }}><IconAssignmentLine size="x-small" /></span>
        : <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: colour(i) }} />}
      <span className="truncate">{i.kind !== "assignment" && i.startsAt ? <span className="text-muted">{fmtTime(i.startsAt)} </span> : ""}{i.title}</span>
    </button>
  );

  // a bigger card for Week and Agenda
  const when = (i: CalItem) => (i.kind === "assignment" ? `Due ${i.startsAt ? fmtTime(i.startsAt) : ""}` : i.startsAt ? `${fmtTime(i.startsAt)}${i.endsAt ? `–${fmtTime(i.endsAt)}` : ""}` : "");
  const eventCard = (i: CalItem) => (
    <button key={i.key} type="button" onClick={() => pick(i)} title={i.title}
      className="k-focus block w-full min-w-0 rounded-lg px-2.5 py-2 text-left text-ink hover:brightness-95" style={{ background: tint(i), borderLeft: `3px solid ${colour(i)}` }}>
      <span className="block text-xs font-semibold" style={{ color: colour(i) }}>{when(i)}</span>
      <span className="block text-sm font-semibold leading-snug">{i.title}</span>
      {i.location && <span className="block truncate text-xs text-muted">{i.location}</span>}
    </button>
  );

  const byDay = new Map<string, CalItem[]>();
  for (const i of shown) byDay.set(dayKey(i.startsAt!), [...(byDay.get(dayKey(i.startsAt!)) ?? []), i]);

  // every day the view covers: 5-6 weeks for Month, 7 days for Week
  const days = Array.from({ length: Math.round((data.end.getTime() - data.start.getTime()) / 86_400_000) }, (_, n) => new Date(data.start.getTime() + n * 86_400_000));
  // hours the week grid shows: 08:00 to 18:00, stretched to hold any earlier or later item
  const placedAll = data.view === "week" ? days.flatMap((d) => layoutDay(byDay.get(dayKey(d)) ?? [])) : [];
  const firstHour = Math.min(8, ...placedAll.map((p) => Math.floor(p.top / 60)));
  const lastHour = Math.min(24, Math.max(18, ...placedAll.map((p) => Math.ceil((p.top + p.height) / 60))));
  const isToday = (d: Date) => dayKey(d) === dayKey(data.today);
  const seg = (on: boolean) => `rounded-md px-3 py-1.5 text-sm font-semibold ${on ? "bg-brand text-white shadow-sm" : "text-ink hover:bg-soft"}`;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_260px]">
      <section aria-label="Calendar" className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h1 className="mr-auto text-2xl font-bold text-ink">{title}</h1>
          <div className="flex items-center gap-1">
            <button type="button" className="k-btn" onClick={() => go(data.view, data.today)}>Today</button>
            <button type="button" className="k-btn px-2" aria-label="Previous" onClick={() => go(data.view, shiftAnchor(data.view, data.anchor, -1))}><IconArrowOpenStartLine /></button>
            <button type="button" className="k-btn px-2" aria-label="Next" onClick={() => go(data.view, shiftAnchor(data.view, data.anchor, 1))}><IconArrowOpenEndLine /></button>
          </div>
          <div role="group" aria-label="Calendar view" className="inline-flex rounded-lg border border-line bg-card p-1">
            {VIEWS.map((v) => <button key={v.id} type="button" aria-pressed={v.id === data.view} className={seg(v.id === data.view)} onClick={() => go(v.id, data.anchor)}>{v.label}</button>)}
          </div>
          {data.canEdit && <button type="button" className="k-btn k-btn-primary" aria-label="Add event" onClick={() => { setError(""); setForm(blank(data.view === "month" ? data.today : data.anchor)); }}><IconAddLine /> Event</button>}
        </div>

        {data.view === "month" ? (
          <div className="k-card overflow-x-auto">
            <div role="grid" aria-label={title} className="grid min-w-[760px] grid-cols-7">
              {WEEKDAYS.map((d) => <div key={d} role="columnheader" className="border-b border-line bg-soft px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted">{d}</div>)}
              {days.map((d, n) => {
                const inMonth = d.getUTCMonth() === data.anchor.getUTCMonth();
                return (
                  <div key={dayKey(d)} role="gridcell" aria-label={fmtDate(d)} className={`min-h-[116px] border-line p-1.5 ${n % 7 ? "border-l" : ""} ${n >= 7 ? "border-t" : ""} ${inMonth ? "bg-card" : "bg-soft"}`}>
                    <span className={`mb-1 grid h-7 w-7 place-items-center rounded-full text-sm ${isToday(d) ? "bg-brand font-bold text-white" : inMonth ? "font-semibold text-ink" : "text-muted"}`}>{d.getUTCDate()}</span>
                    <div className="grid gap-1">{(byDay.get(dayKey(d)) ?? []).map(chip)}</div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : data.view === "week" ? (
          <div className="k-card overflow-x-auto">
            <div className="grid min-w-[760px] grid-cols-[56px_repeat(7,minmax(0,1fr))]">
              <div className="border-b border-line bg-soft" />
              {days.map((d) => (
                <div key={dayKey(d)} className={`border-b border-l border-line px-2 py-3 text-center ${isToday(d) ? "bg-brand-soft" : "bg-soft"}`}>
                  <span className="block text-xs font-semibold uppercase tracking-wide text-muted">{WEEKDAYS[d.getUTCDay()]}</span>
                  <span className={`mx-auto mt-1 grid h-9 w-9 place-items-center rounded-full text-lg font-bold ${isToday(d) ? "bg-brand text-white" : "text-ink"}`}>{d.getUTCDate()}</span>
                </div>
              ))}
              <div aria-hidden className="relative" style={{ height: (lastHour - firstHour) * HOUR_PX }}>
                {Array.from({ length: lastHour - firstHour }, (_, n) => (
                  <span key={n} className="absolute right-2 -translate-y-1/2 text-xs text-muted" style={{ top: n * HOUR_PX, display: n ? "block" : "none" }}>{String(firstHour + n).padStart(2, "0")}:00</span>
                ))}
              </div>
              {days.map((d) => (
                <div key={dayKey(d)} role="group" aria-label={fmtDate(d)} className="relative border-l border-line"
                  style={{ height: (lastHour - firstHour) * HOUR_PX, backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_PX - 1}px, var(--line) ${HOUR_PX - 1}px, var(--line) ${HOUR_PX}px)` }}>
                  {layoutDay(byDay.get(dayKey(d)) ?? []).map((p) => (
                    <button key={p.item.key} type="button" onClick={() => pick(p.item)} title={p.item.title}
                      className="k-focus absolute min-w-0 overflow-hidden rounded-md px-1.5 py-1 text-left text-ink hover:brightness-95"
                      style={{ top: (p.top - firstHour * 60) * HOUR_PX / 60, height: p.height * HOUR_PX / 60 - 2, left: `calc(${(p.col / p.cols) * 100}% + 2px)`, width: `calc(${100 / p.cols}% - 4px)`, background: tint(p.item), borderLeft: `3px solid ${colour(p.item)}` }}>
                      <span className="block truncate text-xs font-semibold" style={{ color: colour(p.item) }}>{when(p.item)}</span>
                      <span className="block truncate text-xs font-semibold leading-snug">{p.item.title}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="k-card divide-y divide-line">
            {[...byDay.entries()].map(([day, list]) => {
              const d = new Date(`${day}T00:00:00Z`);
              return (
                <div key={day} role="group" aria-label={fmtDate(d)} className="flex gap-4 p-4">
                  <div aria-hidden className={`w-16 shrink-0 self-start rounded-lg py-2 text-center ${isToday(d) ? "bg-brand text-white" : "bg-soft text-ink"}`}>
                    <span className="block text-xs font-semibold uppercase">{WEEKDAYS[d.getUTCDay()]}</span>
                    <span className="block text-2xl font-bold leading-tight">{d.getUTCDate()}</span>
                    <span className="block text-xs">{MONTHS[d.getUTCMonth()].slice(0, 3)}</span>
                  </div>
                  <div className="grid min-w-0 flex-1 content-start gap-2">{list.map(eventCard)}</div>
                </div>
              );
            })}
            {!byDay.size && <p className="p-6 text-center text-sm text-muted">Nothing scheduled in this period.</p>}
          </div>
        )}
      </section>

      <aside aria-label="Calendars" className="grid content-start gap-4">
        <div className="k-card p-4">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Calendars</h2>
          {cals.map((c, n) => (
            <label key={c.key} className="flex cursor-pointer items-center gap-2.5 rounded-md px-1 py-1.5 text-sm font-medium text-ink hover:bg-soft">
              <input type="checkbox" className="h-4 w-4" style={{ accentColor: CAL_COLOURS[n % CAL_COLOURS.length] }} checked={!hidden.includes(c.key)} onChange={(e) => setHidden(e.target.checked ? hidden.filter((h) => h !== c.key) : [...hidden, c.key])} />
              <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: CAL_COLOURS[n % CAL_COLOURS.length] }} />
              {c.label}
            </label>
          ))}
        </div>
        <div className="k-card p-4">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Undated</h2>
          {data.undated.length ? data.undated.map((u) => <a key={u.key} href={u.link} className="block py-1 text-sm font-semibold text-brand hover:underline">{u.title}</a>) : <p className="text-sm text-muted">Nothing without a date.</p>}
        </div>
        <a href="/calendar/feed" className="px-1 text-sm font-semibold text-brand hover:underline">Calendar feed (.ics)</a>
      </aside>

      <Modal open={open != null} onDismiss={() => setOpen(null)} label={open?.title ?? "Event"} size="small" shouldCloseOnDocumentClick>
        <Modal.Header><Heading level="h2">{open?.title}</Heading></Modal.Header>
        <Modal.Body>
          {open?.startsAt && <Text as="p">{fmtDate(open.startsAt)}{open.kind !== "assignment" ? `, ${fmtTime(open.startsAt)}${open.endsAt ? `–${fmtTime(open.endsAt)}` : ""}` : ""}</Text>}
          {open?.location && <Text as="p">Location: {open.location}</Text>}
          {open?.details && <Text as="p">{open.details}</Text>}
          {open?.link && <a href={open.link}>Open</a>}
          {error && <Text color="danger" as="p" role="alert">{error}</Text>}
        </Modal.Body>
        <Modal.Footer>
          {open?.editable && data.canEdit && <Button color="danger" onClick={() => remove(open)} margin="0 x-small 0 0">Delete</Button>}
          {open?.editable && data.canEdit && <Button onClick={() => edit(open)} margin="0 x-small 0 0">Edit</Button>}
          <Button onClick={() => setOpen(null)}>Close</Button>
        </Modal.Footer>
      </Modal>

      <Modal open={form != null} onDismiss={() => setForm(null)} label={form?.id ? "Edit event" : "New event"} size="small">
        <Modal.Header><Heading level="h2">{form?.id ? "Edit event" : "New event"}</Heading></Modal.Header>
        <Modal.Body>
          {form && (
            <div style={{ display: "grid", gap: 12 }}>
              <TextInput layout="stacked" display="block" renderLabel="Title" value={form.title} onChange={(_e, v) => setForm({ ...form, title: v })} />
              <DateField label="Starts" value={form.startsAt} onChange={(v) => setForm({ ...form, startsAt: v })} />
              <DateField label="Ends (optional)" value={form.endsAt} onChange={(v) => setForm({ ...form, endsAt: v })} />
              <TextInput layout="stacked" display="block" renderLabel="Location (optional)" value={form.location} onChange={(_e, v) => setForm({ ...form, location: v })} />
              <TextInput layout="stacked" display="block" renderLabel="Details (optional)" value={form.details} onChange={(_e, v) => setForm({ ...form, details: v })} />
              {!form.id && data.courses.some((c) => c.staff) && (
                <SimpleSelect renderLabel="Calendar" value={form.sectionId == null ? "mine" : String(form.sectionId)} onChange={(_e, d) => setForm({ ...form, sectionId: d.value === "mine" ? null : Number(d.value) })}>
                  <SimpleSelect.Option id="mine" value="mine">My calendar</SimpleSelect.Option>
                  {data.courses.filter((c) => c.staff).map((c) => <SimpleSelect.Option key={c.sectionId} id={`s${c.sectionId}`} value={String(c.sectionId)}>{`${c.code} (everyone in the course)`}</SimpleSelect.Option>)}
                </SimpleSelect>
              )}
              {error && <Text color="danger" as="p" role="alert">{error}</Text>}
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={() => setForm(null)} margin="0 x-small 0 0">Cancel</Button>
          <Button color="primary" onClick={save} interaction={busy ? "disabled" : "enabled"}>Save</Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}
