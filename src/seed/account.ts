// Account demo rows (tasks.md 3.17): one current global announcement, and one item shared with the TA. No random numbers.
import { DEMO_TODAY, type Plan } from "./plan";
import type { ModuleSeed } from "./modules";

const DAY = 86_400_000;

export function buildAccount(plan: Plan, mods: ModuleSeed) {
  const admin = plan.siteRoles.find((r) => r.kind === "ADMIN")!.userId;
  const global = [{
    id: 1, authorId: admin, title: "Welcome to the demo term",
    body: "<p>This is a demo with made-up data. Registration for next term opens soon.</p>",
    postAt: new Date(DEMO_TODAY.getTime() - DAY), until: new Date(DEMO_TODAY.getTime() + 21 * DAY),
  }];
  // the story course: its teacher shares one reading with its TA
  const sec = plan.sections.find((s) => s.code === "DATA202_SIASUG 2024-28_T7_A")!;
  const moduleIds = new Set(mods.modules.filter((m) => m.sectionId === sec.id).map((m) => m.id));
  const item = mods.items.find((i) => moduleIds.has(i.moduleId) && i.type !== "header");
  const shared = sec.taId && item
    ? [{ id: 1, toUserId: sec.taId, fromUserId: sec.teacherId, sectionId: sec.id, itemId: item.id, itemType: item.type, title: item.title, createdAt: new Date(DEMO_TODAY.getTime() - 2 * DAY) }]
    : [];
  return { global, shared };
}
