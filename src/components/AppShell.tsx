"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Avatar, Badge, Button, Heading, IconAlertsLine, IconAnalyticsLine, IconCalendarClockLine, IconCalendarMonthLine, IconCheckMarkLine, IconClockLine, IconCoursesLine, IconDashboardLine, IconDocumentLine, IconGradebookLine, IconInboxLine, IconQuestionLine, IconStarLine, SideNavBar, Text, Checkbox, Tray, View, CloseButton } from "@instructure/ui";
import { signOutAction } from "@/actions/auth";
import { setA11yAction } from "@/actions/a11y";
import { markReadAction } from "@/actions/home";
import { leaveStudentViewAction, resetStudentAction } from "@/actions/student-view";
import type { A11y } from "@/lib/a11y";

type Props = {
  name: string; inboxUnread: number; courses: { sectionId: number; name: string; term: string; favorite: boolean }[]; notifications: { unread: number; items: { id: number; title: string; link: string | null; read: boolean }[] };
  isStudent: boolean; isStaff: boolean; isAdmin: boolean; hasAdminArea: boolean; a11y: A11y; studentView: number | null; children: React.ReactNode;
};
type TrayName = "account" | "courses" | "notifications" | "help" | null;

export default function AppShell({ name, inboxUnread, courses, notifications, isStudent, isStaff, isAdmin, hasAdminArea, a11y, studentView, children }: Props) {
  const [minimized, setMinimized] = useState(false);
  const [tray, setTray] = useState<TrayName>(null);
  const [, startTransition] = useTransition();
  const [mount, setMount] = useState<HTMLElement | null>(null);
  const path = usePathname();
  // On a phone the rail hides behind a Menu button and opens over the page.
  const [phone, setPhone] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(max-width: 767px)");
    const sync = () => setPhone(q.matches);
    sync();
    q.addEventListener("change", sync);
    return () => q.removeEventListener("change", sync);
  }, []);
  // Close the menu after a page change (set during render, as React advises, not in an effect).
  const [menuPath, setMenuPath] = useState(path);
  if (menuPath !== path) { setMenuPath(path); setMenu(false); }
  const close = () => setTray(null);
  // The tray sits right of the rail. A transformed box makes the tray's fixed position count from this box, not the window.
  const [railWidth, setRailWidth] = useState(84);
  const open = (t: Exclude<TrayName, null>) => {
    setRailWidth(phone ? 0 : document.querySelector<HTMLElement>("nav[aria-label='Main navigation']")?.offsetWidth ?? 84);
    setMenu(false);
    setTray(t);
  };
  const trayFor = (t: Exclude<TrayName, null>, title: string, body: React.ReactNode) => (
    <Tray label={title} open={tray === t} onDismiss={close} placement="start" size="small" mountNode={mount} shouldCloseOnDocumentClick>
      <View as="div" padding="medium">
        <CloseButton placement="end" offset="small" screenReaderLabel="Close" onClick={close} />
        <Heading level="h2" margin="0 0 medium">{title}</Heading>
        {body}
      </View>
    </Tray>
  );
  const flip = (change: Partial<A11y>) => startTransition(() => setA11yAction(change));

  return (
    <div style={{ display: "flex", flexDirection: phone ? "column" : "row", height: "100vh" }}>
      {phone && (
        <div className="no-print" style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 16px", background: "#2B5A9A", color: "#fff", flex: "none" }}>
          <Button size="small" aria-expanded={menu} onClick={() => setMenu(!menu)}>Menu</Button>
          <strong>Krea Academic Hub</strong>
        </div>
      )}
      {phone && menu && <div onClick={() => setMenu(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.4)", zIndex: 399 }} />}
      <div style={phone ? (menu ? { position: "fixed", top: 0, bottom: 0, left: 0, zIndex: 400, overflowY: "auto" } : { display: "none" }) : { display: "contents" }}>
      <SideNavBar label="Main navigation" toggleLabel={{ expandedLabel: "Minimize navigation", minimizedLabel: "Expand navigation" }} minimized={minimized} onMinimized={(_e, m) => setMinimized(m)}>
        <SideNavBar.Item icon={<Avatar name={name} size="x-small" />} label="Account" onClick={() => open("account")} />
        <SideNavBar.Item icon={<IconDashboardLine />} label="Dashboard" href="/" as={Link} selected={path === "/"} />
        <SideNavBar.Item icon={<IconCoursesLine />} label="Courses" onClick={() => open("courses")} selected={path.startsWith("/courses")} />
        <SideNavBar.Item icon={notifications.unread ? <Badge count={notifications.unread} placement="top end" countUntil={99}><IconAlertsLine /></Badge> : <IconAlertsLine />} label="Notifications" onClick={() => open("notifications")} />
        <SideNavBar.Item icon={<IconCalendarMonthLine />} label="Calendar" href="/calendar" as={Link} selected={path.startsWith("/calendar")} />
        <SideNavBar.Item icon={inboxUnread ? <Badge count={inboxUnread} placement="top end" countUntil={99}><IconInboxLine /></Badge> : <IconInboxLine />} label="Inbox" href="/conversations" as={Link} selected={path.startsWith("/conversations")} />
        {isStudent && <SideNavBar.Item icon={<IconCheckMarkLine />} label="Attendance" href="/attendance" as={Link} selected={path.startsWith("/attendance") || path.startsWith("/leave")} />}
        <SideNavBar.Item icon={<IconCalendarClockLine />} label="Timetable" href="/timetable" as={Link} selected={path.startsWith("/timetable")} />
        {isStudent && <SideNavBar.Item icon={<IconDocumentLine />} label="Registration" href="/registration" as={Link} selected={path.startsWith("/registration")} />}
        {isStudent && <SideNavBar.Item icon={<IconGradebookLine />} label="Grades & Credits" href="/grades-credits" as={Link} selected={path.startsWith("/grades-credits")} />}
        {(isStudent || isStaff) && <SideNavBar.Item icon={<IconStarLine />} label="Feedback" href="/feedback" as={Link} selected={path.startsWith("/feedback")} />}
        {isStaff && <SideNavBar.Item icon={<IconAnalyticsLine />} label={hasAdminArea ? "Admin" : "Reports"} href={hasAdminArea ? "/admin" : "/admin/reports"} as={Link} selected={path.startsWith("/admin") && !path.startsWith("/admin/demo")} />}
        <SideNavBar.Item icon={<IconClockLine />} label="History" href="/account/history" as={Link} selected={path.startsWith("/account/history")} />
        <SideNavBar.Item icon={<IconQuestionLine />} label="Help" onClick={() => open("help")} />
      </SideNavBar>
      </div>

      <div ref={setMount} style={{ position: "fixed", top: 0, bottom: 0, left: railWidth, width: 0, transform: "translateZ(0)", zIndex: 500 }} />
      {trayFor("account", "Account", (
        <>
          <Text as="p" weight="bold">{name}</Text>
          <ul style={{ listStyle: "none", padding: 0, margin: "0 0 12px", display: "grid", gap: 8 }}>
            <li><Link href="/account/profile" onClick={close}>Profile</Link></li>
            <li><Link href="/account/notifications" onClick={close}>Notifications</Link></li>
            <li><Link href="/files" onClick={close}>Files</Link></li>
            <li><Link href="/account/shared" onClick={close}>Shared Content</Link></li>
            <li><Link href="/account/qr" onClick={close}>QR for login</Link></li>
            {isAdmin && <li><Link href="/admin/announcements" onClick={close}>Global Announcements</Link></li>}
            {isAdmin && <li><Link href="/admin/registration" onClick={close}>Registration settings</Link></li>}
          </ul>
          <form action={signOutAction}><button type="submit" style={{ font: "inherit", cursor: "pointer" }}>Sign out</button></form>
          <Heading level="h3" margin="large 0 small">Accessibility</Heading>
          <View as="div" margin="0 0 small"><Checkbox variant="toggle" label="High contrast" size="small" checked={a11y.contrast} onChange={() => flip({ contrast: !a11y.contrast })} /></View>
          <View as="div" margin="0 0 small"><Checkbox variant="toggle" label="Dyslexia-friendly font" size="small" checked={a11y.dyslexia} onChange={() => flip({ dyslexia: !a11y.dyslexia })} /></View>
          <Checkbox variant="toggle" label="Dark mode" size="small" checked={a11y.dark} onChange={() => flip({ dark: !a11y.dark })} />
        </>
      ))}
      {trayFor("courses", "Courses", (
        <>
          <Text as="p" weight="bold" size="small">{courses.some((c) => c.favorite) ? "Favourites" : courses[0]?.term ?? "No courses this term"}</Text>
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {(courses.some((c) => c.favorite) ? courses.filter((c) => c.favorite) : courses).map((c) => (
              <li key={c.sectionId} style={{ margin: "0 0 12px" }}><Link href={`/courses/${c.sectionId}`} onClick={close}>{c.name}</Link></li>
            ))}
          </ul>
          <Text as="p" size="small" color="secondary">Star a course on the All Courses page to pin it here.</Text>
          <Link href="/courses" onClick={close}>All Courses</Link>
        </>
      ))}
      {trayFor("notifications", "Notifications", (
        <>
          {notifications.items.length ? (
            <>
              <View as="div" margin="0 0 small"><Button size="small" onClick={() => startTransition(() => markReadAction())} interaction={notifications.unread ? "enabled" : "disabled"}>Mark all as read</Button></View>
              <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {notifications.items.map((n) => (
                  <li key={n.id} style={{ margin: "0 0 12px", fontWeight: n.read ? 400 : 700 }}>
                    {n.link ? <Link href={n.link} onClick={() => { close(); if (!n.read) startTransition(() => markReadAction(n.id)); }}>{n.title}</Link> : n.title}
                  </li>
                ))}
              </ul>
            </>
          ) : <Text as="p" color="secondary">Nothing new. You will see new assignments, grades and decisions here.</Text>}
        </>
      ))}
      {trayFor("help", "Help", <Text as="p">This is a demo with made-up data. Ask the demo team if something looks wrong.</Text>)}

      <main style={{ flex: 1, minWidth: 0, overflow: "auto" }}>
        {studentView != null && (
          <div role="region" aria-label="Student View" style={{ position: "sticky", top: 0, zIndex: 10, background: "#A8185B", color: "#fff", padding: "8px 24px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <strong style={{ flex: 1 }}>Student View: you are looking at this course as a student. You cannot submit or reply here.</strong>
            <Button size="small" onClick={() => startTransition(() => resetStudentAction(studentView))}>Reset Student</Button>
            <Button size="small" onClick={() => startTransition(() => leaveStudentViewAction(studentView))}>Leave Student View</Button>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
