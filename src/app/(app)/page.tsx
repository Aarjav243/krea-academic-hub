import DashboardView from "@/components/DashboardView";
import { loadDashboard } from "@/data/dashboard";

export default async function Home({ searchParams }: PageProps<"/">) {
  const view = (await searchParams).view === "cards" ? "cards" : "widgets";
  return <DashboardView data={await loadDashboard()} view={view} />;
}
