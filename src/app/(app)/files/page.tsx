import FilesView from "@/components/FilesView";
import { loadFiles } from "@/data/files";

export default async function MyFiles({ searchParams }: PageProps<"/files">) {
  const folder = Number((await searchParams).folder) || null;
  return <main style={{ padding: 24 }}><FilesView data={await loadFiles(null, folder)} /></main>;
}
