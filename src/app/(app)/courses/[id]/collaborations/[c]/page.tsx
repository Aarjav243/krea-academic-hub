import CoursePage from "@/components/CoursePage";
import { CollabDoc } from "@/components/CourseTools";
import { loadCollab } from "@/data/tools";

export default async function Collaboration({ params }: PageProps<"/courses/[id]/collaborations/[c]">) {
  const { id, c } = await params;
  return <CoursePage><CollabDoc data={await loadCollab(Number(id), Number(c))} /></CoursePage>;
}
