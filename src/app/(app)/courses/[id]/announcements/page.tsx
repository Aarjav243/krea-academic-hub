import AnnouncementsView from "@/components/AnnouncementsView";
import CoursePage from "@/components/CoursePage";
import { loadAnnouncements } from "@/data/announcements";

export default async function Announcements({ params }: PageProps<"/courses/[id]/announcements">) {
  return <CoursePage><AnnouncementsView data={await loadAnnouncements(Number((await params).id))} /></CoursePage>;
}
