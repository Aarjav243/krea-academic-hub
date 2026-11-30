import { GlobalAnnouncementsView } from "@/components/AccountView";
import { loadGlobalAnnouncements } from "@/data/account";

export default async function GlobalAnnouncementsPage() {
  const data = await loadGlobalAnnouncements();
  return <main style={{ padding: 24 }}><GlobalAnnouncementsView data={data} /></main>;
}
