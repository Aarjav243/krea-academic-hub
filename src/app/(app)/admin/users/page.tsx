import AdminTabs from "@/components/AdminTabs";
import AdminUsers from "@/components/AdminUsers";
import { loadUsers } from "@/data/admin";

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const data = await loadUsers({ q: one(q.q), role: one(q.role), page: Number(one(q.page)) || 1 });
  return (
    <main style={{ padding: 24 }}>
      <AdminTabs title="Admin" who={data.who} />
      <AdminUsers data={data} />
    </main>
  );
}
