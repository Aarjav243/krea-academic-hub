import CoursePage from "@/components/CoursePage";
import PageView from "@/components/PageView";
import { loadPage } from "@/data/pages";

export default async function ShowPage({ params }: PageProps<"/courses/[id]/pages/[slug]">) {
  const { id, slug } = await params;
  return <CoursePage><PageView data={await loadPage(Number(id), slug)} /></CoursePage>;
}
