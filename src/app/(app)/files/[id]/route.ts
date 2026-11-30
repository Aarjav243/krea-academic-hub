import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { loadFile } from "@/data/files";
import { fileHeaders, parseRange } from "@/lib/files";

export async function GET(req: Request, ctx: RouteContext<"/files/[id]">) {
  const f = await loadFile(Number((await ctx.params).id));
  if ("status" in f) return new Response(f.status === 401 ? "Sign in first" : f.status === 403 ? "Not allowed" : "Not found", { status: f.status });
  const range = parseRange(req.headers.get("range"), f.size);
  const headers: Record<string, string> = { ...fileHeaders(f.name, new URL(req.url).searchParams.has("download")), "Accept-Ranges": "bytes" };
  if (range === "bad") return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${f.size}` } });
  const { start, end } = range ?? { start: 0, end: f.size - 1 };
  headers["Content-Length"] = String(end - start + 1);
  if (range) headers["Content-Range"] = `bytes ${start}-${end}/${f.size}`;
  // an empty file has no bytes to stream (end would be -1)
  const body = f.size === 0 ? null : (Readable.toWeb(createReadStream(f.path, { start, end })) as ReadableStream);
  return new Response(body, { status: range ? 206 : 200, headers });
}
