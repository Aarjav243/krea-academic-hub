import CoursePage from "@/components/CoursePage";
import { DriveView } from "@/components/DriveFiles";
import { loadDrive } from "@/data/drive";

export default async function GoogleDrive({ params }: PageProps<"/courses/[id]/google-drive">) {
  return <CoursePage><DriveView data={await loadDrive(Number((await params).id))} /></CoursePage>;
}
