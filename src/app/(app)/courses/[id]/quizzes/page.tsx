import CoursePage from "@/components/CoursePage";
import QuizzesView from "@/components/QuizzesView";
import { loadQuizzes } from "@/data/quizzes";

export default async function Quizzes({ params }: PageProps<"/courses/[id]/quizzes">) {
  const { id } = await params;
  return <CoursePage><QuizzesView data={await loadQuizzes(Number(id))} /></CoursePage>;
}
