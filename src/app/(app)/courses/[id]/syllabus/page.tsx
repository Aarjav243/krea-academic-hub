import CoursePage from "@/components/CoursePage";
import SyllabusView from "@/components/SyllabusView";
import { loadSyllabus } from "@/data/syllabus";

export default async function SyllabusPage({ params }: PageProps<"/courses/[id]/syllabus">) {
  const { id } = await params;
  return <CoursePage><SyllabusView data={await loadSyllabus(Number(id))} /></CoursePage>;
}
