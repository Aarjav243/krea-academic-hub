import { notFound } from "next/navigation";
import CoursePage from "@/components/CoursePage";
import SpeedGrader from "@/components/SpeedGrader";
import { loadSpeedGrader } from "@/data/speedgrader";

export default async function SpeedGraderPage({ params, searchParams }: PageProps<"/courses/[id]/gradebook/speed_grader">) {
  const { id } = await params;
  const q = await searchParams;
  const assignment = Number(q.assignment);
  if (!Number.isInteger(assignment)) notFound();
  const data = await loadSpeedGrader(Number(id), assignment, q.student ? Number(q.student) : null);
  return <CoursePage><SpeedGrader data={data} /></CoursePage>;
}
