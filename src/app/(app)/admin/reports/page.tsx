import AdminTabs from "@/components/AdminTabs";
import ReportsView from "@/components/ReportsView";
import { loadBelow75 } from "@/data/reports";

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const data = await loadBelow75({ discipline: one(q.discipline) || undefined, sectionId: Number(one(q.section)) || undefined });
  return (
    <main style={{ padding: 24 }}>
      <AdminTabs title="Reports" who={data.who} hide={[...(data.canSeeChangeLog ? [] : ["/admin/change-log"]), ...(data.canSeeLeave ? [] : ["/admin/leave"])]} />
      <ReportsView {...data} />
    </main>
  );
}
