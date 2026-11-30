import AdminTabs from "@/components/AdminTabs";
import ChangeLogView from "@/components/ChangeLogView";
import { loadChangeLog } from "@/data/reports";

export default async function ChangeLogPage({ searchParams }: PageProps<"/admin/change-log">) {
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const filters = { person: one(q.person), course: one(q.course), type: one(q.type), from: one(q.from), to: one(q.to) };
  const data = await loadChangeLog({ ...filters, page: Number(one(q.page)) || 1 });
  return (
    <main style={{ padding: 24 }}>
      <AdminTabs title="Reports" who={data.who} hide={data.canSeeLeave ? [] : ["/admin/leave"]} />
      <ChangeLogView {...data} filters={filters} />
    </main>
  );
}
