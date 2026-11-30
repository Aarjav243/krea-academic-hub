import Link from "next/link";
import { Heading } from "@/components/ui";
import CourseAttendanceView from "@/components/CourseAttendanceView";
import { loadAttendanceCourse } from "@/data/attendance";

const RULE_TEXT = {
  NONE: "This course gives no marks for attendance.",
  ALL_OR_NOTHING: "Full attendance marks if you reach the threshold, otherwise none.",
  PER_CLASS: "Marks for each class you attend (or are on approved leave), up to a maximum.",
} as const;

export default async function AttendanceCoursePage({ params }: PageProps<"/attendance/[section]">) {
  const d = await loadAttendanceCourse(Number((await params).section));
  return (
    <main style={{ padding: 24 }}>
      <p style={{ margin: "0 0 8px" }}><Link href="/attendance">Back to Attendance</Link></p>
      <Heading level="h1" margin="0 0 medium">{d.name}</Heading>
      <CourseAttendanceView schedule={d.schedule} stats={d.stats} rows={d.rows} marks={d.marks} maxMarks={d.maxMarks} ruleText={RULE_TEXT[d.rule.kind]} feedback={d.feedback} form={d.feedbackOpen ? { sectionId: Number((await params).section), label: d.label } : null} />
    </main>
  );
}
