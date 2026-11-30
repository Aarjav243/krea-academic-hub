"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/authorize";
import { db } from "@/lib/db";
import { demoMode } from "@/lib/demo-accounts";
import { resetDemo } from "@/seed/insert";

export type DemoState = { message?: string; error?: string };

export async function setDemoDateAction(_prev: DemoState, formData: FormData): Promise<DemoState> {
  await authorize("demo.clock");
  const text = String(formData.get("today") ?? "");
  const today = new Date(`${text}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(today.getTime())) return { error: "Pick a valid date." };
  await db.demoSettings.upsert({ where: { id: 1 }, update: { today }, create: { id: 1, today } });
  revalidatePath("/", "layout");
  return { message: `Demo date is now ${text}.` };
}

async function reset(): Promise<DemoState> {
  if (!demoMode()) return { error: "Resetting data is switched off." };
  const how = await resetDemo();
  revalidatePath("/", "layout");
  return { message: how === "restored" ? "Demo data is back to the start." : "Demo data was rebuilt from scratch." };
}

export async function resetDemoAction(): Promise<DemoState> {
  await authorize("demo.reset");
  return reset();
}

// The login page also has a Reset link (prd.md section 6). Anyone may use it: the data is made up, and the site is a demo.
export async function resetDemoFromLoginAction(): Promise<DemoState> {
  // public: no one is signed in on the login page
  return reset();
}
