import { AccountTabs, QrView } from "@/components/AccountView";
import { loadQr } from "@/data/account";

export default async function QrPage() {
  const data = await loadQr();
  return <main style={{ padding: 24 }}><AccountTabs title="Account" /><QrView data={data} /></main>;
}
