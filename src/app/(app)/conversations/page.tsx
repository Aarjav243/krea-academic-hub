import InboxView from "@/components/InboxView";
import { loadInbox } from "@/data/inbox";
import { FOLDERS, type Folder } from "@/lib/inbox";

export default async function Inbox({ searchParams }: PageProps<"/conversations">) {
  const q = await searchParams;
  const folder = FOLDERS.find((f) => f.id === q.folder)?.id ?? ("inbox" satisfies Folder);
  const num = (v: unknown) => (typeof v === "string" && Number(v) > 0 ? Number(v) : null);
  return <main className="min-h-full bg-soft p-6"><InboxView data={await loadInbox({ folder, q: typeof q.q === "string" ? q.q : "", course: num(q.course), open: num(q.open), to: num(q.to) })} /></main>;
}
