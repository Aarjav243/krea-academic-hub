import CoursePage from "@/components/CoursePage";
import GradebookView from "@/components/GradebookView";
import MyGradesView from "@/components/MyGradesView";
import { loadCourseGrades } from "@/data/gradebook";

// Same address for everyone: staff get the gradebook, a student gets their own grades.
export default async function CourseGrades({ params }: PageProps<"/courses/[id]/grades">) {
  const d = await loadCourseGrades(Number((await params).id));
  return <CoursePage>{d.staff ? <GradebookView data={d} /> : <MyGradesView data={d} />}</CoursePage>;
}
