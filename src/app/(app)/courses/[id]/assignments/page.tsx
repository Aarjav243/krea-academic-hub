import AssignmentsView from "@/components/AssignmentsView";
import CoursePage from "@/components/CoursePage";
import { loadAssignments } from "@/data/assignments";

export default async function Assignments({ params }: PageProps<"/courses/[id]/assignments">) {
  const data = await loadAssignments(Number((await params).id));
  return <CoursePage><AssignmentsView data={data} /></CoursePage>;
}
