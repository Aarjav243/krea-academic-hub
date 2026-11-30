import { AccountTabs, NoticesView } from "@/components/AccountView";
import { loadNoticeSettings } from "@/data/account";

export default async function NoticesPage() {
  const kinds = await loadNoticeSettings();
  return <main style={{ padding: 24 }}><AccountTabs title="Account" /><NoticesView kinds={kinds} /></main>;
}
