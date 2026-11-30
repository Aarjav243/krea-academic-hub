import CoursePage from "@/components/CoursePage";
import RubricForm from "@/components/RubricForm";
import { loadRubricForm } from "@/data/rubrics";

export default async function EditRubric({ params }: PageProps<"/courses/[id]/rubrics/[r]/edit">) {
  const { id, r } = await params;
  return <CoursePage><RubricForm data={await loadRubricForm(Number(id), Number(r))} /></CoursePage>;
}
