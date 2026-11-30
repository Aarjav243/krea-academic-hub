import CoursePage from "@/components/CoursePage";
import PageForm from "@/components/PageForm";
import { loadPageForm } from "@/data/pages";

export default async function EditPage({ params }: PageProps<"/courses/[id]/pages/[slug]/edit">) {
  const { id, slug } = await params;
  return <CoursePage><PageForm data={await loadPageForm(Number(id), slug)} /></CoursePage>;
}
