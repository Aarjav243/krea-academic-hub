import AdminCourses from "@/components/AdminCourses";
import AdminTabs from "@/components/AdminTabs";
import { loadCourses } from "@/data/admin";

export default async function CoursesPage({ searchParams }: PageProps<"/admin/courses">) {
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const data = await loadCourses({ q: one(q.q), discipline: one(q.discipline), page: Number(one(q.page)) || 1 });
  return (
    <main style={{ padding: 24 }}>
      <AdminTabs title="Admin" who={data.who} />
      <AdminCourses data={data} />
    </main>
  );
}
