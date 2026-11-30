import { notFound, redirect } from "next/navigation";
import CoursePage from "@/components/CoursePage";
import { CourseHomeBody, CourseHomeSidebar } from "@/components/CourseHome";
import { loadCourse } from "@/data/course";
import { loadCourseHome } from "@/data/course-home";

// /courses/[id] is the course home. Every tab has its own folder (assignments/ and so on), so anything else that lands here is a 404.
export default async function CourseTab({ params }: PageProps<"/courses/[id]/[[...tab]]">) {
  const { id, tab } = await params;
  const course = await loadCourse(Number(id));
  if (!tab) {
    const home = await loadCourseHome(course.sectionId);
    if (home.target !== "activity") redirect(`/courses/${course.sectionId}/${home.target === "front" ? "pages/front_page" : home.target}`);
    return <CoursePage sidebar={<CourseHomeSidebar data={home} />}><CourseHomeBody name={course.name} data={home} /></CoursePage>;
  }
  notFound();
}
