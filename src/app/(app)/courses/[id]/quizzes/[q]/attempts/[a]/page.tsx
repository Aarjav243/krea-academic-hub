import CoursePage from "@/components/CoursePage";
import QuizAttemptView from "@/components/QuizAttemptView";
import { loadAttempt } from "@/data/quizzes";

export default async function QuizAttempt({ params }: PageProps<"/courses/[id]/quizzes/[q]/attempts/[a]">) {
  const { id, q, a } = await params;
  return <CoursePage><QuizAttemptView data={await loadAttempt(Number(id), Number(q), Number(a))} /></CoursePage>;
}
