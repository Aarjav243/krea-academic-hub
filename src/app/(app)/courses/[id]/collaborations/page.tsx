import CoursePage from "@/components/CoursePage";
import { CollabsView } from "@/components/CourseTools";
import { loadCollabs } from "@/data/tools";

export default async function Collaborations({ params }: PageProps<"/courses/[id]/collaborations">) {
  return <CoursePage><CollabsView data={await loadCollabs(Number((await params).id))} /></CoursePage>;
}
