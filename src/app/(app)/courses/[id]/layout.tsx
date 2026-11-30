import CourseFrame from "@/components/CourseFrame";
import { loadCourse } from "@/data/course";

export default async function CourseLayout({ children, params }: LayoutProps<"/courses/[id]">) {
  const course = await loadCourse(Number((await params).id));
  return <CourseFrame sectionId={course.sectionId} code={course.code} term={course.term} menu={course.menu}>{children}</CourseFrame>;
}
