import AnnouncementForm from "@/components/AnnouncementForm";
import CoursePage from "@/components/CoursePage";
import { loadAnnouncementForm } from "@/data/announcements";

export default async function EditAnnouncement({ params }: PageProps<"/courses/[id]/announcements/[a]/edit">) {
  const { id, a } = await params;
  return <CoursePage><AnnouncementForm data={await loadAnnouncementForm(Number(id), Number(a))} /></CoursePage>;
}
