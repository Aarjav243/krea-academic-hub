"use client";

import Link from "next/link";
import { Button } from "@instructure/ui";

// A link that looks like a button. It lives here because a server page cannot pass `as={Link}` to a client component.
export default function LinkButton({ href, size, children }: { href: string; size?: "small" | "medium"; children: React.ReactNode }) {
  return <Button as={Link} href={href} size={size}>{children}</Button>;
}
