import CoursePage from "@/components/CoursePage";
import RubricView from "@/components/RubricView";
import { loadRubric } from "@/data/rubrics";

export default async function ShowRubric({ params }: PageProps<"/courses/[id]/rubrics/[r]">) {
  const { id, r } = await params;
  return <CoursePage><RubricView data={await loadRubric(Number(id), Number(r))} /></CoursePage>;
}
