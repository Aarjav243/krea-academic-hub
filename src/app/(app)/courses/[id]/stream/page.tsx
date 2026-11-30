import CoursePage from "@/components/CoursePage";
import { StreamView } from "@/components/StreamView";
import { loadStream } from "@/data/stream";

export default async function Stream({ params }: PageProps<"/courses/[id]/stream">) {
  return <CoursePage><StreamView data={await loadStream(Number((await params).id))} /></CoursePage>;
}
