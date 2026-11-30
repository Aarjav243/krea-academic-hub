import CoursePage from "@/components/CoursePage";
import DiscussionView from "@/components/DiscussionView";
import { loadDiscussion } from "@/data/discussions";

export default async function ShowDiscussion({ params }: PageProps<"/courses/[id]/discussions/[d]">) {
  const { id, d } = await params;
  return <CoursePage><DiscussionView data={await loadDiscussion(Number(id), Number(d))} /></CoursePage>;
}
