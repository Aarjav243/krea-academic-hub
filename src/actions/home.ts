"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth";
import { markRead, toggleFavorite } from "@/lib/home-data";

// The bell: mark one notification (or all) as read. Only the signed-in person's own rows.
export async function markReadAction(id?: number) {
  // public: any signed-in person; the person comes from the session, never from the page
  const actor = await getActor();
  if (!actor) redirect("/login");
  await markRead(actor.id, id);
  revalidatePath("/", "layout");
}

// The star on a course.
export async function toggleFavoriteAction(sectionId: number): Promise<{ error?: string }> {
  // public: any signed-in person; toggleFavorite refuses a course the person is not in
  const actor = await getActor();
  if (!actor) redirect("/login");
  try {
    await toggleFavorite(actor.id, sectionId);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
  revalidatePath("/", "layout");
  return {};
}
