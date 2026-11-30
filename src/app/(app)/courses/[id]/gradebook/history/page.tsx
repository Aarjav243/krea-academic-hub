import { ForbiddenError } from "@/lib/authorize";
import { notFound } from "next/navigation";
import CoursePage from "@/components/CoursePage";
import GradeHistoryView from "@/components/GradeHistoryView";
import LinkButton from "@/components/LinkButton";
import { Heading } from "@/components/ui";
import { loadGradeHistory } from "@/data/gradebook";

export default async function GradebookHistory({ params }: PageProps<"/courses/[id]/gradebook/history">) {
  const id = Number((await params).id);
  const rows = await loadGradeHistory(id).catch((e) => { if (e instanceof ForbiddenError) notFound(); throw e; });
  return (
    <CoursePage>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 16px" }}>
        <Heading level="h1">Gradebook History</Heading>
        <LinkButton href={`/courses/${id}/grades`}>Back to Gradebook</LinkButton>
      </div>
      <GradeHistoryView rows={rows} />
    </CoursePage>
  );
}
