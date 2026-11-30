import { AccountTabs, SharedView } from "@/components/AccountView";
import { loadShared } from "@/data/account";

export default async function SharedPage() {
  const data = await loadShared();
  return <main style={{ padding: 24 }}><AccountTabs title="Account" /><SharedView data={data} /></main>;
}
