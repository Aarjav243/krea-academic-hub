import CoursePage from "@/components/CoursePage";
import DiscussionsView from "@/components/DiscussionsView";
import { loadDiscussions } from "@/data/discussions";

export default async function Discussions({ params }: PageProps<"/courses/[id]/discussions">) {
  const { id } = await params;
  return <CoursePage><DiscussionsView data={await loadDiscussions(Number(id))} /></CoursePage>;
}
