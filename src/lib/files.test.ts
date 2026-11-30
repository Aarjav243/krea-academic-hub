import { expect, test } from "vitest";
import { canMoveFolder, checkName, fileHeaders, folderPath, fmtSize, mimeFromName, previewKind, quotaLeft, QUOTA, parseRange } from "./files";

const folders = [
  { id: 1, parentId: null, name: "Lectures" },
  { id: 2, parentId: 1, name: "Week 1" },
  { id: 3, parentId: 2, name: "Slides" },
  { id: 4, parentId: null, name: "Readings" },
];

test("a folder path lists the folders from the top down", () => {
  expect(folderPath(folders, 3).map((f) => f.name)).toEqual(["Lectures", "Week 1", "Slides"]);
  expect(folderPath(folders, null)).toEqual([]);
  expect(folderPath(folders, 99)).toEqual([]);
});

test("a folder cannot move into itself or into something inside it", () => {
  expect(canMoveFolder(folders, 1, 1)).toBe(false);
  expect(canMoveFolder(folders, 1, 3)).toBe(false);
  expect(canMoveFolder(folders, 3, 1)).toBe(true);
  expect(canMoveFolder(folders, 3, null)).toBe(true);
  expect(canMoveFolder(folders, 4, 2)).toBe(true);
});

test("a name must be filled, short, free of slashes, and new among its neighbours", () => {
  expect(() => checkName("  ", [])).toThrow("name");
  expect(() => checkName("a/b", [])).toThrow("slash");
  expect(() => checkName("x".repeat(101), [])).toThrow("100");
  expect(() => checkName("readings", ["Readings"])).toThrow("already");
  expect(checkName("  Notes ", ["Readings"])).toBe("Notes");
});

test("the preview kind comes from the type, then the file ending", () => {
  expect(previewKind("application/pdf", "a.bin")).toBe("pdf");
  expect(previewKind("application/octet-stream", "Slides.PDF")).toBe("pdf");
  expect(previewKind("image/png", "a.png")).toBe("image");
  expect(previewKind("video/mp4", "a.mp4")).toBe("video");
  expect(previewKind("audio/mpeg", "a.mp3")).toBe("audio");
  expect(previewKind("text/csv", "a.csv")).toBe("text");
  expect(previewKind("application/octet-stream", "notes.txt")).toBe("text");
  expect(previewKind("application/vnd.openxmlformats-officedocument.wordprocessingml.document", "a.docx")).toBe("none");
});

test("sizes read in plain units", () => {
  expect(fmtSize(0)).toBe("0 KB");
  expect(fmtSize(1536)).toBe("1.5 KB");
  expect(fmtSize(5 * 1024 * 1024)).toBe("5 MB");
  expect(fmtSize(3 * 1024 ** 3)).toBe("3 GB");
});

test("the quota is what is left, never below zero", () => {
  expect(quotaLeft(0)).toBe(QUOTA);
  expect(quotaLeft(QUOTA + 5)).toBe(0);
});

test("a Range header gives the byte window, or says it cannot be met", () => {
  expect(parseRange(null, 100)).toBeNull();
  expect(parseRange("bytes=0-9", 100)).toEqual({ start: 0, end: 9 });
  expect(parseRange("bytes=90-", 100)).toEqual({ start: 90, end: 99 });
  expect(parseRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
  expect(parseRange("bytes=50-500", 100)).toEqual({ start: 50, end: 99 });
  expect(parseRange("bytes=100-", 100)).toBe("bad");
  expect(parseRange("bytes=9-3", 100)).toBe("bad");
  expect(parseRange("bytes=-0", 100)).toBe("bad");
  expect(parseRange("bytes=0-1,5-6", 100)).toBeNull(); // several ranges: send the whole file
  expect(parseRange("items=0-1", 100)).toBeNull();
});


test("the file type comes from the name, never from what the browser claims", () => {
  expect(mimeFromName("Slides.PDF")).toBe("application/pdf");
  expect(mimeFromName("pic.jpeg")).toBe("image/jpeg");
  expect(mimeFromName("page.html")).toBe("application/octet-stream");
  expect(mimeFromName("logo.svg")).toBe("application/octet-stream");
  expect(mimeFromName("noextension")).toBe("application/octet-stream");
});

test("an uploaded HTML or SVG file is only ever sent as a download, with nosniff", () => {
  for (const name of ["evil.html", "evil.svg", "evil.htm", "evil.xhtml"]) {
    const h = fileHeaders(name, false);
    expect(h["Content-Disposition"]).toMatch(/^attachment/);
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["Content-Type"]).toBe("application/octet-stream");
  }
});

test("safe types open inline in a sandbox; a PDF skips the sandbox so the browser viewer still works; ?download forces a download", () => {
  const png = fileHeaders("pic.png", false);
  expect(png["Content-Disposition"]).toMatch(/^inline/);
  expect(png["Content-Security-Policy"]).toBe("sandbox");
  expect(fileHeaders("a.pdf", false)["Content-Security-Policy"]).toBeUndefined();
  expect(fileHeaders("a.pdf", true)["Content-Disposition"]).toMatch(/^attachment/);
  expect(fileHeaders("Résumé.pdf", false)["Content-Disposition"]).toContain("filename*=UTF-8''R%C3%A9sum%C3%A9.pdf");
});
