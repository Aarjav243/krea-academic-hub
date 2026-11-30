import { notFound } from "next/navigation";
import CoursePage from "@/components/CoursePage";
import IndividualGradebook from "@/components/IndividualGradebook";
import LinkButton from "@/components/LinkButton";
import { Heading } from "@/components/ui";
import { loadCourseGrades } from "@/data/gradebook";

export default async function IndividualView({ params }: PageProps<"/courses/[id]/gradebook/individual">) {
  const id = Number((await params).id);
  const d = await loadCourseGrades(id);
  if (!d.staff) notFound(); // a student never sees the class
  return (
    <CoursePage>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 16px" }}>
        <Heading level="h1">Individual View</Heading>
        <LinkButton href={`/courses/${id}/grades`}>Back to Gradebook</LinkButton>
      </div>
      <IndividualGradebook data={d} />
    </CoursePage>
  );
}
