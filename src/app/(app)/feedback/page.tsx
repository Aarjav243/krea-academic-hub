import FeedbackView from "@/components/FeedbackView";
import { loadFeedback } from "@/data/feedback";

export default async function FeedbackPage({ searchParams }: PageProps<"/feedback">) {
  const q = await searchParams;
  const id = Number(typeof q.section === "string" ? q.section : "");
  return <main className="min-h-full bg-soft p-6"><FeedbackView data={await loadFeedback(Number.isInteger(id) && id > 0 ? id : undefined)} /></main>;
}
