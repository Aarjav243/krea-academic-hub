import AnnouncementView from "@/components/AnnouncementView";
import CoursePage from "@/components/CoursePage";
import { loadAnnouncement } from "@/data/announcements";

export default async function ShowAnnouncement({ params }: PageProps<"/courses/[id]/announcements/[a]">) {
  const { id, a } = await params;
  return <CoursePage><AnnouncementView data={await loadAnnouncement(Number(id), Number(a))} /></CoursePage>;
}
