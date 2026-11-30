import CoursePage from "@/components/CoursePage";
import PageForm from "@/components/PageForm";
import { loadPageForm } from "@/data/pages";

export default async function NewPage({ params }: PageProps<"/courses/[id]/pages/new">) {
  return <CoursePage><PageForm data={await loadPageForm(Number((await params).id), null)} /></CoursePage>;
}
