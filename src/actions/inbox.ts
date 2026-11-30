"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/authorize";
import { getToday } from "@/lib/demo-clock";
import { demoNow } from "@/lib/assignment";
import { deleteForMe, reply, setArchived, setStarred, setUnread, startConversation } from "@/lib/inbox-data";
import { saveUpload } from "@/lib/storage";

type Result = { error?: string; id?: number };

// Every action starts with authorize("inbox.use"): anyone signed in, but not in Student View. Who may write to whom is in inbox-data.ts.
async function run(work: () => Promise<number | void>): Promise<Result> {
  try {
    const id = await work();
    revalidatePath("/conversations");
    return id ? { id } : {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
}

// Attachments are saved as the sender's own files that appear on no Files page (listed: false); only the conversation can open them.
async function attach(form: FormData, ownerId: number) {
  const ids: number[] = [];
  for (const f of form.getAll("file")) if (f instanceof File && f.size > 0) ids.push((await saveUpload(f, ownerId, undefined, undefined, { listed: false })).id);
  return ids;
}

// Form fields: recipients (comma list of ids), subject, body, course (id or empty), file (any number).
export async function sendMessageAction(form: FormData): Promise<Result> {
  const actor = await authorize("inbox.use");
  return run(async () =>
    startConversation({
      senderId: actor.id, isAdmin: actor.siteRoles.some((r) => r.kind === "ADMIN"), now: demoNow(await getToday()),
      recipientIds: String(form.get("recipients") ?? "").split(",").filter(Boolean).map(Number),
      subject: String(form.get("subject") ?? ""), body: String(form.get("body") ?? ""),
      sectionId: form.get("course") ? Number(form.get("course")) : null, fileIds: await attach(form, actor.id),
    }),
  );
}

// Form fields: body, file (any number).
export async function replyAction(conversationId: number, form: FormData): Promise<Result> {
  const actor = await authorize("inbox.use");
  return run(async () => reply({ conversationId, authorId: actor.id, body: String(form.get("body") ?? ""), fileIds: await attach(form, actor.id), now: demoNow(await getToday()) }));
}

export async function starAction(conversationId: number, starred: boolean): Promise<Result> {
  const actor = await authorize("inbox.use");
  return run(() => setStarred({ conversationId, userId: actor.id, starred }));
}

// No revalidatePath here: it would re-render the open conversation, and opening marks it read again. The screen closes it and loads fresh data.
export async function markUnreadAction(conversationId: number): Promise<Result> {
  const actor = await authorize("inbox.use");
  try {
    await setUnread({ conversationId, userId: actor.id });
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
}

export async function deleteConversationAction(conversationId: number): Promise<Result> {
  const actor = await authorize("inbox.use");
  return run(() => deleteForMe({ conversationId, userId: actor.id }));
}

export async function archiveAction(conversationId: number, archived: boolean): Promise<Result> {
  const actor = await authorize("inbox.use");
  return run(() => setArchived({ conversationId, userId: actor.id, archived }));
}
