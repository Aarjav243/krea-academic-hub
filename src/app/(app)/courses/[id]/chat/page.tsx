import CoursePage from "@/components/CoursePage";
import { ChatView } from "@/components/CourseTools";
import { loadChat } from "@/data/tools";

export default async function Chat({ params }: PageProps<"/courses/[id]/chat">) {
  return <CoursePage><ChatView data={await loadChat(Number((await params).id))} /></CoursePage>;
}
