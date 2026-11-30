import AssignmentDetail from "@/components/AssignmentDetail";
import CoursePage from "@/components/CoursePage";
import { loadAssignment } from "@/data/assignments";

export default async function Assignment({ params }: PageProps<"/courses/[id]/assignments/[a]">) {
  const { id, a } = await params;
  const data = await loadAssignment(Number(id), Number(a));
  return <CoursePage><AssignmentDetail data={data} /></CoursePage>;
}
