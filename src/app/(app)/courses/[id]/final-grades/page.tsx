import { EmptyState, Heading, Text } from "@/components/ui";
import CoursePage from "@/components/CoursePage";
import FinalGradesForm from "@/components/FinalGradesForm";
import { loadFinalGrades } from "@/data/final-grades";

export default async function FinalGradesPage({ params }: PageProps<"/courses/[id]/final-grades">) {
  const sectionId = Number((await params).id);
  const rows = await loadFinalGrades(sectionId);
  return (
    <CoursePage>
      <Heading level="h1" margin="0 0 medium">Final Grades</Heading>
      {rows.length ? <FinalGradesForm sectionId={sectionId} rows={rows} /> : <EmptyState title="No students" message="Final grades can be entered once students are enrolled." />}
      <Text as="p" size="small" color="secondary">Note: the grade scale and grade points are still to be checked against the official handbook.</Text>
    </CoursePage>
  );
}
