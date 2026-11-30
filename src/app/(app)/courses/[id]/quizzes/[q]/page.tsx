import CoursePage from "@/components/CoursePage";
import QuizView from "@/components/QuizView";
import { loadQuiz } from "@/data/quizzes";

export default async function ShowQuiz({ params }: PageProps<"/courses/[id]/quizzes/[q]">) {
  const { id, q } = await params;
  return <CoursePage><QuizView data={await loadQuiz(Number(id), Number(q))} /></CoursePage>;
}
