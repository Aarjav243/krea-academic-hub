import { Heading, EmptyState } from "@/components/ui";
import AttendanceReport from "@/components/AttendanceReport";
import AttendanceRoster from "@/components/AttendanceRoster";
import CoursePage from "@/components/CoursePage";
import { loadCourseAttendance } from "@/data/attendance";

export default async function CourseAttendance({ params, searchParams }: PageProps<"/courses/[id]/attendance">) {
  const id = Number((await params).id);
  const session = Number((await searchParams).session) || undefined;
  const data = await loadCourseAttendance(id, session);
  return (
    <CoursePage>
      <Heading level="h1" margin="0 0 medium">Attendance</Heading>
      {data.kind === "student" ? (
        data.rows.length ? <AttendanceReport rows={data.rows} stats={data.stats} fileName="attendance.csv" /> : <EmptyState title="No classes yet" message="Attendance shows up after the first class." />
      ) : data.sessionId === null ? (
        <EmptyState title="No classes yet" message="Attendance shows up after the first class." />
      ) : (
        <AttendanceRoster sessions={data.sessions} sessionId={data.sessionId} rows={data.students} canMark={data.canMark} />
      )}
    </CoursePage>
  );
}
