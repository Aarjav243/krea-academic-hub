import { loadCalendarFeed } from "@/data/calendar";

// The calendar feed. It needs the person to be signed in (a real feed link would carry a secret token; not part of the demo).
export async function GET() {
  return new Response(await loadCalendarFeed(), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="krea-calendar.ics"' } });
}
