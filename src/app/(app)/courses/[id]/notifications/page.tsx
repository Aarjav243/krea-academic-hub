import CoursePage from "@/components/CoursePage";
import { CourseNoticesView } from "@/components/StreamView";
import { loadCourseNotices } from "@/data/stream";

export default async function CourseNotices({ params }: PageProps<"/courses/[id]/notifications">) {
  return <CoursePage><CourseNoticesView data={await loadCourseNotices(Number((await params).id))} /></CoursePage>;
}
