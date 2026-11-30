import AdminTabs from "@/components/AdminTabs";
import AdminTerms from "@/components/AdminTerms";
import { loadTerms } from "@/data/admin";

export default async function TermsPage() {
  const data = await loadTerms();
  return (
    <main style={{ padding: 24 }}>
      <AdminTabs title="Admin" who="admin" />
      <AdminTerms data={data} />
    </main>
  );
}
