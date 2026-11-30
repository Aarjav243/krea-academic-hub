import { EmptyState, Heading } from "@/components/ui";
import LinkButton from "@/components/LinkButton";
import AttendanceCards from "@/components/AttendanceCards";
import { loadMyAttendance } from "@/data/attendance";

export default async function AttendancePage() {
  const cards = await loadMyAttendance();
  return (
    <main style={{ padding: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 16px" }}>
        <Heading level="h1">Attendance</Heading>
        <LinkButton href="/leave">My Absence</LinkButton>
      </div>
      {cards.length ? <AttendanceCards cards={cards} /> : <EmptyState title="No courses this term" message="Your courses show up here once you are enrolled." />}
    </main>
  );
}
