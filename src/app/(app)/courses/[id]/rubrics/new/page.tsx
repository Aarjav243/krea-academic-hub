import CoursePage from "@/components/CoursePage";
import RubricForm from "@/components/RubricForm";
import { loadRubricForm } from "@/data/rubrics";

export default async function NewRubric({ params }: PageProps<"/courses/[id]/rubrics/new">) {
  return <CoursePage><RubricForm data={await loadRubricForm(Number((await params).id), null)} /></CoursePage>;
}
