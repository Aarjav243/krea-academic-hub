import AdminTabs from "@/components/AdminTabs";
import { AdminDisciplines } from "@/components/AdminTerms";
import { loadTerms } from "@/data/admin";

// ponytail: reuses loadTerms (it returns the disciplines too); split the loader if it ever gets slow.
export default async function DisciplinesPage() {
  const data = await loadTerms();
  return (
    <main style={{ padding: 24 }}>
      <AdminTabs title="Admin" who="admin" />
      <AdminDisciplines data={data} />
    </main>
  );
}
