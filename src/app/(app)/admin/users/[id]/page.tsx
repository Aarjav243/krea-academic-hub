import { notFound } from "next/navigation";
import AdminTabs from "@/components/AdminTabs";
import AdminUserDetail from "@/components/AdminUserDetail";
import { loadUser } from "@/data/admin";

export default async function UserPage({ params }: PageProps<"/admin/users/[id]">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const data = await loadUser(id);
  return (
    <main style={{ padding: 24 }}>
      <AdminTabs title="Admin" who={data.who} />
      <AdminUserDetail data={data} />
    </main>
  );
}
