import CoursePage from "@/components/CoursePage";
import DiscussionForm from "@/components/DiscussionForm";
import { loadDiscussionForm } from "@/data/discussions";

export default async function NewDiscussion({ params }: PageProps<"/courses/[id]/discussions/new">) {
  const { id } = await params;
  return <CoursePage><DiscussionForm data={await loadDiscussionForm(Number(id), null)} /></CoursePage>;
}
