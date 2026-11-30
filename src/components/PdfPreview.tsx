"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Text } from "./ui";

// Draws a PDF with pdf.js, one page at a time, with Previous / Next and zoom (a small version of Canvas's file preview).
// ponytail: the worker is a copy of node_modules/pdfjs-dist/build/pdf.worker.min.mjs in public/; copy it again after upgrading pdfjs-dist.
export default function PdfPreview({ url }: { url: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const doc = useRef<import("pdfjs-dist").PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [zoom, setZoom] = useState(1.2);
  const [error, setError] = useState("");

  useEffect(() => {
    let dead = false;
    let task: import("pdfjs-dist").PDFDocumentLoadingTask | null = null;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        task = pdfjs.getDocument({ url });
        const d = await task.promise;
        if (dead) return;
        doc.current = d;
        setPages(d.numPages);
        setPage(1);
      } catch {
        if (!dead) setError("This PDF could not be shown. Use Download instead.");
      }
    })();
    return () => { dead = true; doc.current = null; void task?.destroy(); }; // frees the worker's memory
  }, [url]);

  useEffect(() => {
    if (!pages || !canvas.current) return;
    let task: { cancel: () => void } | null = null;
    (async () => {
      let p;
      try { p = await doc.current!.getPage(page); } catch { return setError("This page could not be shown. Use Download instead."); }
      if (!canvas.current) return;
      const view = p.getViewport({ scale: zoom });
      const c = canvas.current!;
      c.width = view.width;
      c.height = view.height;
      const render = p.render({ canvas: c, viewport: view });
      task = render;
      await render.promise.catch(() => {}); // a cancelled draw (zoom or page changed) is fine
    })();
    return () => task?.cancel();
  }, [page, pages, zoom]);

  if (error) return <Text as="p" color="danger">{error}</Text>;
  return (
    <div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", margin: "0 0 8px" }}>
        <Button size="small" onClick={() => setPage((p) => Math.max(1, p - 1))} interaction={page > 1 ? "enabled" : "disabled"}>Previous page</Button>
        <Text>Page {page} of {pages || "…"}</Text>
        <Button size="small" onClick={() => setPage((p) => Math.min(pages, p + 1))} interaction={page < pages ? "enabled" : "disabled"}>Next page</Button>
        <Button size="small" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(1)))}>Zoom out</Button>
        <Button size="small" onClick={() => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(1)))}>Zoom in</Button>
      </div>
      <div style={{ overflow: "auto", maxHeight: "70vh", background: "#eee", textAlign: "center" }}>
        <canvas ref={canvas} aria-label={`PDF page ${page}`} />
      </div>
    </div>
  );
}
