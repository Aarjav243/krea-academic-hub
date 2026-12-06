import { getActor } from "@/lib/auth";
import { MAX_COURSE_FILE, stageUpload } from "@/lib/storage";

// Step 1 of a big upload (course files, module files, recordings): the browser sends just the file, and it goes to disk piece by piece.
// The reply is a ticket; step 2 is the normal save action, which checks permissions and limits and keeps the file (see openStaged).
// Kept out of src/proxy.ts on purpose: the proxy would hold the whole body in memory. So this checks sign-in itself.
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return Response.json({ error: "Sign in first." }, { status: 401 });
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || new URL(origin).host !== host) return Response.json({ error: "Not allowed." }, { status: 403 }); // another site cannot upload as this person
  if (!req.body) return Response.json({ error: "Choose a file to upload." }, { status: 400 });
  if (Number(req.headers.get("content-length")) > MAX_COURSE_FILE) return Response.json({ error: `That file is bigger than ${MAX_COURSE_FILE / 1024 / 1024} MB.` }, { status: 413 });
  try {
    return Response.json({ token: await stageUpload(actor.id, req.body) });
  } catch (e) {
    return Response.json({ error: e instanceof Error && e.message.includes("bigger") ? e.message : "Could not upload. Try again." }, { status: 400 });
  }
}
