import AssignmentForm from "@/components/AssignmentForm";
import CoursePage from "@/components/CoursePage";
import { loadAssignmentForm } from "@/data/assignments";

export default async function NewAssignment({ params }: PageProps<"/courses/[id]/assignments/new">) {
  const data = await loadAssignmentForm(Number((await params).id), null);
  return <CoursePage><AssignmentForm data={data} /></CoursePage>;
}
