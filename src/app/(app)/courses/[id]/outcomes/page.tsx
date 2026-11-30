import CoursePage from "@/components/CoursePage";
import OutcomesView from "@/components/OutcomesView";
import { loadOutcomes } from "@/data/outcomes";

export default async function Outcomes({ params }: PageProps<"/courses/[id]/outcomes">) {
  return <CoursePage><OutcomesView data={await loadOutcomes(Number((await params).id))} /></CoursePage>;
}
