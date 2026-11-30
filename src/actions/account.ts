"use server";

import { revalidatePath } from "next/cache";
import { authorize, sectionTarget } from "@/lib/authorize";
import { importShared, moveCardChoice, postGlobal, removeGlobal, removeShared, saveCardChoice, saveNoticeKinds, saveProfile } from "@/lib/account-data";
import type { Profile } from "@/lib/account";
import { getToday } from "@/lib/demo-clock";
import { demoNow } from "@/lib/assignment";

type Result = { error?: string };

async function run(paths: string[], work: () => Promise<void>): Promise<Result> {
  try {
    await work();
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
  for (const p of paths) revalidatePath(p);
  return {};
}

// Account actions start with authorize("account.own"): anyone signed in, but not in Student View. Global announcements need "announcement.global".
export async function saveProfileAction(input: Profile): Promise<Result> {
  const actor = await authorize("account.own");
  return run(["/account/profile"], () => saveProfile(actor.id, input));
}

export async function saveNoticesAction(off: string[]): Promise<Result> {
  const actor = await authorize("account.own");
  return run(["/account/notifications"], () => saveNoticeKinds(actor.id, off));
}

export async function importSharedAction(id: number, toSectionId: number): Promise<Result> {
  const actor = await authorize("account.own");
  await authorize("content.edit", await sectionTarget(toSectionId));
  return run(["/account/shared"], () => importShared({ id, userId: actor.id, toSectionId }));
}

export async function removeSharedAction(id: number): Promise<Result> {
  const actor = await authorize("account.own");
  return run(["/account/shared"], () => removeShared({ id, userId: actor.id }));
}

// Dates arrive as ISO text; an empty "from" means now.
export async function postGlobalAction(input: { title: string; body: string; postAt: string; until: string }): Promise<Result> {
  const actor = await authorize("announcement.global");
  return run(["/admin/announcements", "/"], async () => {
    const now = demoNow(await getToday());
    await postGlobal({ authorId: actor.id, title: input.title, body: input.body, postAt: input.postAt ? new Date(input.postAt) : now, until: input.until ? new Date(input.until) : null });
  });
}

export async function removeGlobalAction(id: number): Promise<Result> {
  await authorize("announcement.global");
  return run(["/admin/announcements", "/"], () => removeGlobal(id));
}

// Card colour, nickname and order on the dashboard (the person's own choices).
export async function saveCardAction(sectionId: number, color: string, nickname: string): Promise<Result> {
  const actor = await authorize("account.own");
  return run(["/"], () => saveCardChoice({ userId: actor.id, sectionId, color, nickname }));
}

export async function moveCardAction(shown: number[], sectionId: number, dir: "up" | "down"): Promise<Result> {
  const actor = await authorize("account.own");
  return run(["/"], () => moveCardChoice({ userId: actor.id, shown, sectionId, dir }));
}
