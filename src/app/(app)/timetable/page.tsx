import TimetableView from "@/components/TimetableView";
import { loadTimetable, type TimetableView as View } from "@/data/timetable";

export default async function TimetablePage({ searchParams }: PageProps<"/timetable">) {
  const q = await searchParams;
  const view: View = q.view === "day" ? "day" : "week";
  return <main className="min-h-full bg-soft p-6"><TimetableView data={await loadTimetable(view, typeof q.date === "string" ? q.date : undefined)} /></main>;
}
