// Browser side of a big upload: send each file to /upload first (it goes straight to disk), then put the tickets in the form
// under "upload" for the save action (read on the server by stagedFrom in storage.ts).
export async function addUploads(form: FormData, files: Iterable<File>): Promise<{ error?: string }> {
  for (const file of files) {
    const r = await fetch("/upload", { method: "POST", body: file }).catch(() => null);
    const j: { token?: string; error?: string } = (await r?.json().catch(() => null)) ?? {};
    if (!r?.ok || !j.token) return { error: j.error ?? "Could not upload. Check your connection and try again." };
    form.append("upload", JSON.stringify({ token: j.token, name: file.name }));
  }
  return {};
}
