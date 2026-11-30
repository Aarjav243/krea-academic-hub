import CoursePage from "@/components/CoursePage";
import { LiveView } from "@/components/LiveClasses";
import { loadLive } from "@/data/live";

export default async function BigBlueButton({ params }: PageProps<"/courses/[id]/bigbluebutton">) {
  return <CoursePage><LiveView data={await loadLive(Number((await params).id))} /></CoursePage>;
}
