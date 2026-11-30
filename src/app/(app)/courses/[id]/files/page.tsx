import CoursePage from "@/components/CoursePage";
import FilesView from "@/components/FilesView";
import { loadFiles } from "@/data/files";

export default async function Files({ params, searchParams }: PageProps<"/courses/[id]/files">) {
  const folder = Number((await searchParams).folder) || null;
  return <CoursePage><FilesView data={await loadFiles(Number((await params).id), folder)} /></CoursePage>;
}
