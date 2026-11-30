import { Heading, Text } from "@/components/ui";
import PrintButton from "@/components/PrintButton";
import { loadGradesCredits } from "@/data/grades-credits";

const fmt = (n: number | null) => (n === null ? "–" : n.toFixed(2));

// Transcript (task 9.3): the mark list laid out to print. "Download" is the browser's Save as PDF.
export default async function TranscriptPage() {
  const d = await loadGradesCredits();
  return (
    <main style={{ padding: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 16px" }}>
        <Heading level="h1">Transcript</Heading>
        <PrintButton>Download transcript (PDF)</PrintButton>
      </div>
      <Text as="p" weight="bold">{d.info.name}</Text>
      <Text as="p">Roll number: {d.info.rollNo}</Text>
      <Text as="p">Specialisation: {d.info.specialisation || "–"}</Text>
      {d.terms.map((t) => (
        <section key={t.termId} aria-label={`Term ${t.number}`} style={{ margin: "16px 0", breakInside: "avoid" }}>
          <Heading level="h3" margin="0 0 x-small">Term {t.number} <Text size="small" color="secondary">{t.name}</Text></Heading>
          {/* plain table: InstUI Table's parts (Table.Head ...) cannot be used from a server component */}
          <table aria-label={`Term ${t.number} courses`} style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={{ textAlign: "left", borderBottom: "1px solid #888" }}><th>Course</th><th>Grade</th><th>Credits</th></tr></thead>
            <tbody>
              {t.rows.map((r) => (
                <tr key={r.enrollmentId} style={{ borderBottom: "1px solid #ddd" }}><td>{r.code} {r.title}</td><td>{r.letter ?? "In progress"}</td><td>{r.credits}</td></tr>
              ))}
            </tbody>
          </table>
          <Text weight="bold" as="p">Term {t.number} Credits : {t.credits} | TGPA : {fmt(t.tgpa)}</Text>
        </section>
      ))}
      <Text weight="bold" as="p">Total Credits : {d.totalCredits} | CGPA : {fmt(d.cgpa)}</Text>
      <Text as="p" size="small" color="secondary">Demo transcript with made-up data. Not an official record.</Text>
    </main>
  );
}
