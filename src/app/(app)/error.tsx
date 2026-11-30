"use client";

import Link from "next/link";
import { Heading, Text } from "@instructure/ui";

// Shown when a page refuses the signed-in person (the loaders throw "Not allowed"), or breaks.
export default function AppError() {
  return (
    <main style={{ padding: 24 }}>
      <Heading level="h1" margin="0 0 small">You do not have access to this page</Heading>
      <Text as="p">Your account is not allowed to open it, or it could not be loaded.</Text>
      <Link href="/">Back to the dashboard</Link>
    </main>
  );
}
