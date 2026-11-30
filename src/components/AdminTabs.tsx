"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heading } from "@instructure/ui";
import type { Who } from "@/lib/admin";

// Overview, Users and Courses are for admin and HOD; Terms, Disciplines and Feedback are admin only. Reports, Change log and Leave stay as before.
const TABS = [
  { href: "/admin", label: "Overview", exact: true, for: ["admin", "hod"] },
  { href: "/admin/users", label: "Users", for: ["admin", "hod"] },
  { href: "/admin/courses", label: "Courses", for: ["admin", "hod"] },
  { href: "/admin/terms", label: "Terms", for: ["admin"] },
  { href: "/admin/disciplines", label: "Disciplines", for: ["admin"] },
  { href: "/admin/feedback", label: "Feedback", for: ["admin"] },
  { href: "/admin/reports", label: "Reports", for: ["admin", "hod", "staff"] },
  { href: "/admin/change-log", label: "Change log", for: ["admin", "hod", "staff"] },
  { href: "/admin/leave", label: "Leave requests", for: ["admin", "hod", "staff"] },
];

// Sub-navigation shared by the admin pages. `hide` lists hrefs the person may not open.
export default function AdminTabs({ title, who = "staff", hide = [] }: { title: string; who?: Who; hide?: string[] }) {
  const path = usePathname();
  return (
    <>
      <Heading level="h1" margin="0 0 small">{title}</Heading>
      <nav aria-label="Admin sections" style={{ display: "flex", flexWrap: "wrap", gap: 24, borderBottom: "1px solid var(--border)", margin: "0 0 24px" }}>
        {TABS.filter((t) => t.for.includes(who) && !hide.includes(t.href)).map((t) => {
          const on = t.exact ? path === t.href : path.startsWith(t.href);
          return (
            <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} style={{ padding: "8px 0", textDecoration: "none", color: "inherit", fontWeight: on ? 700 : 400, borderBottom: on ? "3px solid #0374B5" : "3px solid transparent" }}>
              {t.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
