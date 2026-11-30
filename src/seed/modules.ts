// Modules for every running course (tasks.md 3.1): headers, a reading page, a link, and the course's own assignments, by week.
// Made apart from detail.ts with its own random numbers, so adding modules never changes any other made-up data.
import { DEMO_TODAY, int, mulberry32, pick, type Plan } from "./plan";
import type { Detail } from "./detail";

const DAY = 86_400_000;
const TOPICS = ["Getting started", "Core ideas", "Methods and tools", "Applications", "Case studies", "Review and revision"];
const LINKS: [string, string][] = [["Khan Academy practice", "https://www.khanacademy.org/"], ["Reading list (Google Doc)", "https://docs.google.com/document/d/example-reading-list"], ["Lecture recording playlist", "https://www.youtube.com/"]];

export type ModuleSeed = {
  pages: { id: number; sectionId: number; slug: string; title: string; bodyHtml: string; published: boolean; frontPage: boolean }[];
  modules: { id: number; sectionId: number; name: string; position: number; published: boolean; unlockAt: Date | null; requireSequential: boolean; prereqIds: string }[];
  items: { id: number; moduleId: number; position: number; indent: number; type: string; title: string; refId: number | null; url: string | null; published: boolean; requirement: string | null }[];
  completions: { itemId: number; userId: number; viewedAt: Date }[];
};

export function buildModules(plan: Plan, detail: Detail): ModuleSeed {
  const r = mulberry32(20261001);
  const out: ModuleSeed = { pages: [], modules: [], items: [], completions: [] };
  const sectionsWithClasses = plan.sections.filter((s) => s.termId !== plan.nextTermId);
  const byDue = (a: { dueAt: Date }, b: { dueAt: Date }) => a.dueAt.getTime() - b.dueAt.getTime();

  for (const sec of sectionsWithClasses) {
    const current = sec.termId === plan.currentTermId;
    const work = detail.assignments.filter((a) => a.sectionId === sec.id && a.published).sort(byDue);
    const count = 3 + int(r, 3);
    const mods: ModuleSeed["modules"] = [];
    for (let k = 0; k < count; k++) {
      // in the running term the last module is not open yet: the story for "locked"
      const notYet = current && k === count - 1;
      mods.push({
        id: out.modules.length + k + 1, sectionId: sec.id, name: `Module ${k + 1}: ${TOPICS[k]}`, position: k, published: true,
        unlockAt: notYet ? new Date(DEMO_TODAY.getTime() + (5 + int(r, 10)) * DAY) : null,
        requireSequential: sec.id % 4 === 0 && k === 0,
        prereqIds: current && sec.id % 3 === 0 && k === 2 ? String(out.modules.length + 2) : "", // module 3 waits for module 2
      });
    }
    out.modules.push(...mods);

    mods.forEach((m, k) => {
      const add = (type: string, title: string, refId: number | null, requirement: string | null, o: { url?: string; indent?: number } = {}) => {
        const item = { id: out.items.length + 1, moduleId: m.id, position: out.items.filter((i) => i.moduleId === m.id).length, indent: o.indent ?? 0, type, title, refId, url: o.url ?? null, published: true, requirement };
        out.items.push(item);
        return item;
      };
      add("header", `Week ${k * 2 + 1} to ${k * 2 + 2}`, null, null);
      const page = { id: out.pages.length + 1, sectionId: sec.id, slug: `reading-${k + 1}`, title: `Reading ${k + 1}: ${TOPICS[k]}`, bodyHtml: `<p>Notes for ${TOPICS[k].toLowerCase()}. Read before the next class.</p>`, published: true, frontPage: false };
      out.pages.push(page);
      add("page", page.title, page.id, "must_view", { indent: 1 });
      if (r() < 0.6) { const [t, url] = pick(r, LINKS); add("link", t, null, r() < 0.5 ? "must_view" : null, { url, indent: 1 }); }
      // the course's assignments, spread over the modules in due-date order
      for (const a of work.filter((_, i) => i % count === k)) add("assignment", a.title, a.id, r() < 0.6 ? "must_submit" : null);
    });

    if (!current) continue;
    // Students of the running term have opened most of what they could (not a locked module), so progress looks real.
    const first = out.modules.length - count;
    for (const m of mods.slice(0, count - 1)) {
      if (m.prereqIds && m.id === first + 3) continue; // behind a prerequisite
      for (const i of out.items.filter((x) => x.moduleId === m.id && x.requirement === "must_view")) {
        for (const uid of sec.studentIds) if (r() < 0.7) out.completions.push({ itemId: i.id, userId: uid, viewedAt: new Date(DEMO_TODAY.getTime() - int(r, 14) * DAY) });
      }
    }
  }
  return out;
}
