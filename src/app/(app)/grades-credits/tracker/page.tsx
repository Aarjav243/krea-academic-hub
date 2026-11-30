import Link from "next/link";
import { Heading, Text } from "@/components/ui";
import TrackerView from "@/components/TrackerView";
import { loadCreditTracker } from "@/data/grades-credits";

export default async function TrackerPage() {
  const tracker = await loadCreditTracker();
  return (
    <main style={{ padding: 24 }}>
      <p style={{ margin: "0 0 8px" }}><Link href="/grades-credits">Back to Grades &amp; Credits</Link></p>
      <Heading level="h1" margin="0 0 medium">Credit tracker</Heading>
      <TrackerView tracker={tracker} />
      <Text as="p" size="small" color="secondary">Note: the credit numbers for each degree are still to be checked against the official handbook. A course counts toward only one program: the first one that fits.</Text>
    </main>
  );
}
