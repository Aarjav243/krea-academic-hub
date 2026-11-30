import CoursePage from "@/components/CoursePage";
import QuizEditor from "@/components/QuizEditor";
import { loadQuizEditor } from "@/data/quizzes";

export default async function EditQuiz({ params }: PageProps<"/courses/[id]/quizzes/[q]/edit">) {
  const { id, q } = await params;
  return <CoursePage><QuizEditor data={await loadQuizEditor(Number(id), Number(q))} /></CoursePage>;
}
