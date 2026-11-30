import CoursePage from "@/components/CoursePage";
import QuizOptions from "@/components/QuizOptions";
import { loadNewQuiz } from "@/data/quizzes";

export default async function NewQuiz({ params, searchParams }: PageProps<"/courses/[id]/quizzes/new">) {
  const { id } = await params;
  const kind = (await searchParams).kind === "new" ? "new" : "classic";
  return <CoursePage><QuizOptions {...await loadNewQuiz(Number(id), kind)} /></CoursePage>;
}
