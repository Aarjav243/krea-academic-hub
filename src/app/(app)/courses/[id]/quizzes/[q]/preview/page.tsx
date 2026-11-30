import CoursePage from "@/components/CoursePage";
import TakeQuiz from "@/components/TakeQuiz";
import { loadQuizPreview } from "@/data/quizzes";

export default async function PreviewQuiz({ params }: PageProps<"/courses/[id]/quizzes/[q]/preview">) {
  const { id, q } = await params;
  return <CoursePage><TakeQuiz data={await loadQuizPreview(Number(id), Number(q))} /></CoursePage>;
}
