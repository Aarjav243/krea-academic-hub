import RegistrationAdmin from "@/components/RegistrationAdmin";
import { loadRegistrationAdmin } from "@/data/registration";

export default async function RegistrationAdminPage() {
  const data = await loadRegistrationAdmin();
  return <main className="min-h-full bg-soft p-6">{data ? <RegistrationAdmin data={data} /> : <p>No term is open for registration.</p>}</main>;
}
