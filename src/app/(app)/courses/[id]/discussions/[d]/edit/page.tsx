import CoursePage from "@/components/CoursePage";
import DiscussionForm from "@/components/DiscussionForm";
import { loadDiscussionForm } from "@/data/discussions";

export default async function EditDiscussion({ params }: PageProps<"/courses/[id]/discussions/[d]/edit">) {
  const { id, d } = await params;
  return <CoursePage><DiscussionForm data={await loadDiscussionForm(Number(id), Number(d))} /></CoursePage>;
}
