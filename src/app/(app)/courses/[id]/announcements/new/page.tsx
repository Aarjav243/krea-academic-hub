import AnnouncementForm from "@/components/AnnouncementForm";
import CoursePage from "@/components/CoursePage";
import { loadAnnouncementForm } from "@/data/announcements";

export default async function NewAnnouncement({ params }: PageProps<"/courses/[id]/announcements/new">) {
  return <CoursePage><AnnouncementForm data={await loadAnnouncementForm(Number((await params).id), null)} /></CoursePage>;
}
