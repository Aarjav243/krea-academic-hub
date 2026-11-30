"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/authorize";
import { demoNow } from "@/lib/assignment";
import { getToday } from "@/lib/demo-clock";
import { createEvent, setEventDone, deleteEvent, editEvent, type EventFields } from "@/lib/calendar-data";

type Result = { error?: string };
export type EventInput = { sectionId: number | null; title: string; details: string; startsAt: string; endsAt: string; location: string };

const fields = (i: EventInput): EventFields => ({ title: i.title, details: i.details, startsAt: new Date(i.startsAt), endsAt: i.endsAt ? new Date(i.endsAt) : null, location: i.location });

// Every action starts with authorize("calendar.own"): anyone signed in, but not in Student View. The rules about whose event it
// is, and who may add a course event, are in calendar-data.ts.
async function run(work: (a: { userId: number; staffSectionIds: number[] }) => Promise<void>): Promise<Result> {
  const actor = await authorize("calendar.own");
  try {
    await work({ userId: actor.id, staffSectionIds: actor.enrollments.filter((e) => e.role !== "STUDENT").map((e) => e.sectionId) });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
  revalidatePath("/calendar");
  return {};
}

export async function createEventAction(input: EventInput): Promise<Result> {
  await authorize("calendar.own");
  return run(async (a) => void (await createEvent({ ...a, sectionId: input.sectionId, fields: fields(input) })));
}

export async function editEventAction(id: number, input: EventInput): Promise<Result> {
  await authorize("calendar.own");
  return run((a) => editEvent({ ...a, id, fields: fields(input) }));
}

export async function deleteEventAction(id: number): Promise<Result> {
  await authorize("calendar.own");
  return run((a) => deleteEvent({ ...a, id }));
}

// The dashboard's tick on a personal task.
export async function setTaskDoneAction(id: number, done: boolean): Promise<Result> {
  await authorize("calendar.own");
  const r = await run(async (a) => setEventDone({ id, userId: a.userId, done, now: demoNow(await getToday()) }));
  revalidatePath("/");
  return r;
}
