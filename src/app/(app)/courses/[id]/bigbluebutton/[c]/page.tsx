import CoursePage from "@/components/CoursePage";
import { RoomView } from "@/components/LiveClasses";
import { loadRoom } from "@/data/live";

export default async function Room({ params }: PageProps<"/courses/[id]/bigbluebutton/[c]">) {
  const { id, c } = await params;
  return <CoursePage><RoomView data={await loadRoom(Number(id), Number(c))} /></CoursePage>;
}
