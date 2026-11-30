import { Heading, Text, View } from "@/components/ui";
import LinkButton from "@/components/LinkButton";
import MarkList from "@/components/MarkList";
import TrendChart from "@/components/TrendChart";
import { loadGradesCredits } from "@/data/grades-credits";

export default async function GradesCreditsPage() {
  const d = await loadGradesCredits();
  return (
    <main style={{ padding: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 16px" }}>
        <Heading level="h1">Grades &amp; Credits</Heading>
        <span style={{ display: "flex", gap: 8 }}>
          <LinkButton href="/grades-credits/transcript">Transcript</LinkButton>
          <LinkButton href="/grades-credits/tracker">Credit tracker</LinkButton>
        </span>
      </div>
      <View as="section" borderWidth="small" borderRadius="medium" padding="medium" margin="0 0 large" aria-label="Student details">
        <Text as="p" weight="bold">{d.info.name}</Text>
        <Text as="p">Roll number: {d.info.rollNo}</Text>
        <Text as="p">Email: {d.info.email}</Text>
        <Text as="p">CGPA: {d.cgpa === null ? "–" : d.cgpa.toFixed(2)}</Text>
        <Text as="p">Specialisation: {d.info.specialisation || "–"}</Text>
      </View>
      {d.terms.length > 0 && (
        <>
          <Heading level="h2" margin="0 0 small">TGPA and CGPA by term</Heading>
          <TrendChart terms={d.terms} />
        </>
      )}
      <Heading level="h2" margin="large 0 small">Mark list</Heading>
      {d.terms.length ? <MarkList terms={d.terms} types={d.types} totalCredits={d.totalCredits} cgpa={d.cgpa} /> : <Text as="p">No courses yet.</Text>}
      <Text as="p" size="small" color="secondary">Note: grade points, credit numbers and the CGPA rules follow the project spec and are still to be checked against the official handbook.</Text>
    </main>
  );
}
