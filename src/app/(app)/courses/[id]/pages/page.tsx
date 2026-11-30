import CoursePage from "@/components/CoursePage";
import PagesView from "@/components/PagesView";
import { loadPages } from "@/data/pages";

export default async function Pages({ params }: PageProps<"/courses/[id]/pages">) {
  return <CoursePage><PagesView data={await loadPages(Number((await params).id))} /></CoursePage>;
}
