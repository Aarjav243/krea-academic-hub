import { AccountTabs, HistoryView } from "@/components/AccountView";
import { loadHistory } from "@/data/account";

export default async function HistoryPage() {
  const rows = await loadHistory();
  return <main style={{ padding: 24 }}><AccountTabs title="Account" /><HistoryView rows={rows} /></main>;
}
