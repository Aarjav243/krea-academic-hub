"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Breadcrumb, IconOffLine, Text } from "@instructure/ui";
import type { MenuItem } from "@/lib/course-menu";

type Props = { sectionId: number; code: string; term: string; menu: MenuItem[]; children: React.ReactNode };

// Breadcrumb bar on top, course menu on the left, page on the right (Canvas new interface).
export default function CourseFrame({ sectionId, code, term, menu, children }: Props) {
  const base = `/courses/${sectionId}`;
  const path = usePathname();
  const current = menu.find((m) => m.key !== "home" && (path === `${base}/${m.key}` || path.startsWith(`${base}/${m.key}/`)));
  return (
    <div>
      <div style={{ padding: "12px 24px", borderBottom: "1px solid var(--border)" }}>
        <Breadcrumb label="You are here:">
          <Breadcrumb.Link href={base} as={Link}>{code}</Breadcrumb.Link>
          <Breadcrumb.Link>{current?.label ?? "Home"}</Breadcrumb.Link>
        </Breadcrumb>
      </div>
      <div className="course-body" style={{ display: "flex" }}>
        <nav aria-label="Course menu" className="course-menu" style={{ width: 200, padding: "16px 24px", flexShrink: 0 }}>
          <Text as="div" size="x-small" color="secondary" transform="uppercase">{term.replace(/^SIAS /, "")}</Text>
          <ul style={{ listStyle: "none", padding: 0, margin: "12px 0 0" }}>
            {menu.map((m) => {
              const href = m.key === "home" ? base : `${base}/${m.key}`;
              const active = m.key === "home" ? path === base : path === href || path.startsWith(`${href}/`);
              return (
                <li key={m.key} style={{ margin: "0 0 10px", fontWeight: active ? 700 : 400 }}>
                  <Link href={href} aria-current={active ? "page" : undefined} style={{ color: active ? "var(--ink)" : "var(--brand)", textDecoration: "none" }}>{m.label}</Link>
                  {m.hidden && <span title="Hidden from students"> <IconOffLine title="Hidden from students" /></span>}
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="course-content" style={{ flex: 1, minWidth: 0, padding: 24 }}>{children}</div>
      </div>
    </div>
  );
}
