import CoursePage from "@/components/CoursePage";
import { NotebookView } from "@/components/CourseTools";
import { loadNotebook } from "@/data/tools";

export default async function Notebook({ params }: PageProps<"/courses/[id]/notebook">) {
  return <CoursePage><NotebookView data={await loadNotebook(Number((await params).id))} /></CoursePage>;
}
