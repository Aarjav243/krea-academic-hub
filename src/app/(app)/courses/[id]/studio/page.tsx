import CoursePage from "@/components/CoursePage";
import { StudioView } from "@/components/StudioView";
import { loadStudio } from "@/data/studio";

export default async function Studio({ params }: PageProps<"/courses/[id]/studio">) {
  return <CoursePage><StudioView data={await loadStudio(Number((await params).id))} /></CoursePage>;
}
