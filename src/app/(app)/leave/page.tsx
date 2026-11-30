import Link from "next/link";
import { Heading, Text } from "@/components/ui";
import MissedClasses from "@/components/MissedClasses";
import LeaveForm from "@/components/LeaveForm";
import LeaveTable from "@/components/LeaveTable";
import { loadMyLeave } from "@/data/leave";

export default async function LeavePage({ searchParams }: PageProps<"/leave">) {
  const from = (await searchParams).from;
  const initialFrom = typeof from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : "";
  const { leaves, absences } = await loadMyLeave();
  return (
    <main style={{ padding: 24 }}>
      <p style={{ margin: "0 0 8px" }}><Link href="/attendance">Back to Attendance</Link></p>
      <Heading level="h1" margin="0 0 medium">My Absence</Heading>

      <Heading level="h2" margin="0 0 small">Apply for leave</Heading>
      <LeaveForm key={initialFrom} initialFrom={initialFrom} />

      <Heading level="h2" margin="large 0 small">Classes you missed</Heading>
      {absences.length ? (
        <MissedClasses absences={absences} />
      ) : (
        <Text as="p">You have no missed classes that are not covered by leave.</Text>
      )}

      <Heading level="h2" margin="large 0 small">My leave requests</Heading>
      {leaves.length ? <LeaveTable leaves={leaves} /> : <Text as="p">You have not applied for leave.</Text>}
    </main>
  );
}
