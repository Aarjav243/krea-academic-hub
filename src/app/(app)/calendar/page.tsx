import CalendarView from "@/components/CalendarView";
import { loadCalendar } from "@/data/calendar";
import type { CalView } from "@/lib/calendar";

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const q = await searchParams;
  const view: CalView = q.view === "week" || q.view === "agenda" ? q.view : "month";
  return <main className="min-h-full bg-soft p-6"><CalendarView data={await loadCalendar(view, typeof q.date === "string" ? q.date : undefined)} /></main>;
}
