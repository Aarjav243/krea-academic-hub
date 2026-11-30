import AdminFeedback from "@/components/AdminFeedback";
import AdminTabs from "@/components/AdminTabs";
import { loadFeedbackAdmin } from "@/data/feedback";

export default async function AdminFeedbackPage({ searchParams }: PageProps<"/admin/feedback">) {
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const data = await loadFeedbackAdmin({ q: one(q.q), page: Number(one(q.page)) || 1 });
  return (
    <main style={{ padding: 24 }}>
      <AdminTabs title="Admin" who="admin" />
      <AdminFeedback data={data} />
    </main>
  );
}
