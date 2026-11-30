// Groups, Files-page folders and three small shared sample files for every running course (tasks.md 3.10 and 3.11).
// No random numbers, so adding this never changes any other made-up data.
import { DEMO_TODAY, type Plan } from "./plan";

const DAY = 86_400_000;

// A tiny one-page PDF with a line of text. Offsets are worked out here so any reader opens it without repair.
function samplePdf(line: string) {
  const stream = `BT /F1 20 Tf 72 700 Td (${line}) Tj ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const at = objs.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out);
}

// path is relative to storage/. Every course points at the same copy.
export const SAMPLE_FILES = {
  outline: { path: "seed-course-outline.pdf", name: "Course outline.pdf", mime: "application/pdf", bytes: samplePdf("Course outline (made-up sample)") },
  slides: { path: "seed-week-1-slides.pdf", name: "Week 1 slides.pdf", mime: "application/pdf", bytes: samplePdf("Week 1 slides (made-up sample)") },
  readings: { path: "seed-reading-list.txt", name: "Reading list.txt", mime: "text/plain", bytes: Buffer.from("Reading list (made-up sample)\n1. Chapter 1\n2. Chapter 2\n") },
  draft: { path: "seed-answer-key-draft.txt", name: "Answer key (draft).txt", mime: "text/plain", bytes: Buffer.from("Draft answer key (made-up sample). Staff only.\n") },
};

export function buildCourseExtras(plan: Plan) {
  const groups: { sectionId: number; name: string; memberIds: string }[] = [];
  const folders: { id: number; sectionId: number; name: string }[] = [];
  const files: { sectionId: number; folderId: number | null; ownerId: number; name: string; mime: string; size: number; path: string; listed: boolean; hidden: boolean; createdAt: Date }[] = [];
  for (const s of plan.sections.filter((x) => x.termId === plan.currentTermId)) {
    if (s.studentIds.length >= 6) {
      groups.push({ sectionId: s.id, name: "Team A", memberIds: s.studentIds.slice(0, 3).join(",") });
      groups.push({ sectionId: s.id, name: "Team B", memberIds: s.studentIds.slice(3, 6).join(",") });
    }
    const folder = (name: string) => { const f = { id: folders.length + 1, sectionId: s.id, name }; folders.push(f); return f.id; };
    const lectures = folder("Lectures");
    const readings = folder("Readings");
    const add = (k: keyof typeof SAMPLE_FILES, folderId: number | null, daysAgo: number, hidden = false) => {
      const f = SAMPLE_FILES[k];
      files.push({ sectionId: s.id, folderId, ownerId: s.teacherId, name: f.name, mime: f.mime, size: f.bytes.length, path: f.path, listed: true, hidden, createdAt: new Date(DEMO_TODAY.getTime() - daysAgo * DAY) });
    };
    add("outline", null, 14);
    add("slides", lectures, 10);
    add("readings", readings, 9);
    add("draft", null, 3, true);
  }
  return { groups, folders, files };
}
