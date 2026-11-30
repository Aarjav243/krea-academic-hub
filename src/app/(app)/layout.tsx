import { cookies } from "next/headers";
import { loadShell } from "@/data/shell";
import AppShell from "@/components/AppShell";
import { A11Y_COOKIE, parseA11y } from "@/lib/a11y";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const shell = await loadShell();
  const a11y = parseA11y((await cookies()).get(A11Y_COOKIE)?.value);
  return <AppShell name={shell.name} inboxUnread={shell.inboxUnread} courses={shell.courses} notifications={shell.notifications} isStudent={shell.isStudent} isStaff={shell.isStaff} isAdmin={shell.isAdmin} hasAdminArea={shell.hasAdminArea} a11y={a11y} studentView={shell.studentView}>{children}</AppShell>;
}
