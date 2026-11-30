import CoursePage from "@/components/CoursePage";
import TakeQuiz from "@/components/TakeQuiz";
import { loadTake } from "@/data/quizzes";

export default async function Take({ params }: PageProps<"/courses/[id]/quizzes/[q]/take">) {
  const { id, q } = await params;
  return <CoursePage><TakeQuiz data={await loadTake(Number(id), Number(q))} /></CoursePage>;
}
