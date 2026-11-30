// Files page rules (tasks.md 3.11). Pure: no database.
export const QUOTA = 500 * 1024 * 1024; // a person's own Files (made-up limit)

type FolderLike = { id: number; parentId: number | null; name: string };

// The folders from the top down to `id`.
export function folderPath<T extends FolderLike>(folders: T[], id: number | null): T[] {
  const out: T[] = [];
  for (let cur = folders.find((f) => f.id === id); cur && out.length < 50; cur = folders.find((f) => f.id === cur!.parentId)) out.unshift(cur);
  return out;
}

// A folder may not go into itself or into a folder inside it. `into` null = the top.
export const canMoveFolder = (folders: FolderLike[], id: number, into: number | null) => into == null || !folderPath(folders, into).some((f) => f.id === id);

// `siblings` are the other names in the same place. Returns the trimmed name.
export function checkName(name: string, siblings: string[]) {
  const n = name.trim();
  if (!n) throw new Error("Give it a name.");
  if (n.length > 100) throw new Error("A name can be at most 100 letters.");
  if (/[\\/]/.test(n)) throw new Error("A name cannot have a slash.");
  if (siblings.some((s) => s.toLowerCase() === n.toLowerCase())) throw new Error("Something with that name is already here.");
  return n;
}

export type Preview = "pdf" | "image" | "video" | "audio" | "text" | "none";
export function previewKind(mime: string, name: string): Preview {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("text/") || ["txt", "csv", "md"].includes(ext)) return "text";
  return "none";
}

export function fmtSize(bytes: number) {
  const unit = (n: number, u: string) => `${Math.round(n * 10) / 10} ${u}`;
  if (bytes >= 1024 ** 3) return unit(bytes / 1024 ** 3, "GB");
  if (bytes >= 1024 ** 2) return unit(bytes / 1024 ** 2, "MB");
  return unit(bytes / 1024, "KB");
}

export const quotaLeft = (used: number) => Math.max(0, QUOTA - used);

// One byte window from a Range header ("bytes=0-99", "bytes=50-", "bytes=-10"), null = send the whole file, "bad" = 416.
// ponytail: a header with several ranges is answered with the whole file; add multipart/byteranges if a client needs it.
export function parseRange(header: string | null, size: number): { start: number; end: number } | "bad" | null {
  const m = header && /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (!m[1] && !m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(size - Number(m[2]), 0);
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start >= size || start > end || (!m[1] && Number(m[2]) === 0) ? "bad" : { start, end };
}

// Only these types are ever shown inside the site. The type comes from the file name, never from the browser's claim;
// everything else (HTML, SVG, Office files ...) is sent as a download so it cannot run scripts on our address.
const SAFE_INLINE: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", wav: "audio/wav", txt: "text/plain", csv: "text/plain", md: "text/plain",
};
export const mimeFromName = (name: string) => SAFE_INLINE[name.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";

// Response headers for /files/[id]. A PDF skips the CSP sandbox because the browser's PDF viewer will not open inside one (the in-app viewer fetches the bytes and is not affected).
export function fileHeaders(name: string, download: boolean): Record<string, string> {
  const type = mimeFromName(name);
  const inline = !download && type !== "application/octet-stream";
  const h: Record<string, string> = {
    "Content-Type": type,
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${encodeURIComponent(name)}"; filename*=UTF-8''${encodeURIComponent(name)}`,
  };
  if (type !== "application/pdf") h["Content-Security-Policy"] = "sandbox";
  return h;
}
