import Link from "next/link";
import { loadDemoToday } from "@/data/demo";
import DemoControls from "./controls";

export default async function DemoAdminPage() {
  const today = await loadDemoToday();
  return (
    <main style={{ maxWidth: 560, margin: "48px auto", padding: "0 16px" }}>
      <p><Link href="/">Back to the site</Link></p>
      <DemoControls today={today.toISOString().slice(0, 10)} />
    </main>
  );
}
