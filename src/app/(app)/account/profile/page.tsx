import { AccountTabs, ProfileView } from "@/components/AccountView";
import { loadProfile } from "@/data/account";

export default async function ProfilePage() {
  const data = await loadProfile();
  return <main style={{ padding: 24 }}><AccountTabs title="Account" /><ProfileView data={data} /></main>;
}
