import AdminTabs from "@/components/AdminTabs";
import LeaveTable from "@/components/LeaveTable";
import { EmptyState, Text } from "@/components/ui";
import { loadLeaveQueue } from "@/data/leave";

export default async function LeaveQueuePage() {
  const { leaves, isAdmin, who } = await loadLeaveQueue();
  return (
    <main style={{ padding: 24 }}>
      <AdminTabs title="Reports" who={who} />
      <Text as="p" color="secondary">
        {isAdmin ? "You decide for the admin and, if you wish, for every course at once." : "You decide for the courses you teach. The admin gives the last approval."}
      </Text>
      {leaves.length ? <LeaveTable leaves={leaves} decide showStudent /> : <EmptyState title="No leave requests" message="Requests show up here when a student applies." />}
    </main>
  );
}
