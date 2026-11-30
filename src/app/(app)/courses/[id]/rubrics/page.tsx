import CoursePage from "@/components/CoursePage";
import RubricsView from "@/components/RubricsView";
import { loadRubrics } from "@/data/rubrics";

export default async function Rubrics({ params }: PageProps<"/courses/[id]/rubrics">) {
  return <CoursePage><RubricsView data={await loadRubrics(Number((await params).id))} /></CoursePage>;
}
