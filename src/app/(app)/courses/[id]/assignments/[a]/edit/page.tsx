import AssignmentForm from "@/components/AssignmentForm";
import CoursePage from "@/components/CoursePage";
import { loadAssignmentForm } from "@/data/assignments";

export default async function EditAssignment({ params }: PageProps<"/courses/[id]/assignments/[a]/edit">) {
  const { id, a } = await params;
  const data = await loadAssignmentForm(Number(id), Number(a));
  return <CoursePage><AssignmentForm data={data} /></CoursePage>;
}
