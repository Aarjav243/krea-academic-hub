"use client";

import Link from "next/link";
import { EmptyState, Heading, Text } from "./ui";
import { fmtDateTime } from "@/lib/format";
import type { loadCourseNotices, loadStream } from "@/data/stream";

// What is new in the course, newest first. Items a student cannot see yet are marked for staff.
export function StreamView({ data }: { data: Awaited<ReturnType<typeof loadStream>> }) {
  return (
    <>
      <Heading level="h1" margin="0 0 medium">Course Stream</Heading>
      {data.items.length ? (
        <ul aria-label="Course stream" style={{ listStyle: "none", margin: 0, padding: 0, border: "1px solid var(--border)", borderRadius: 4 }}>
          {data.items.map((i, n) => (
            <li key={i.key} style={{ padding: "12px 16px", borderTop: n ? "1px solid var(--border)" : undefined }}>
              <Link href={i.link} style={{ color: "var(--brand)", fontWeight: 700 }}>{i.title}</Link>
              <div><Text size="small" color="secondary">{i.kind}{i.hidden ? " · not visible to students yet" : ""}{i.at.getTime() > 0 ? ` · ${fmtDateTime(i.at)}` : ""}</Text></div>
            </li>
          ))}
        </ul>
      ) : <EmptyState title="Nothing yet" message="Announcements, assignments, discussions and quizzes show here." />}
    </>
  );
}

export function CourseNoticesView({ data }: { data: Awaited<ReturnType<typeof loadCourseNotices>> }) {
  return (
    <>
      <Heading level="h1" margin="0 0 medium">Course Notifications</Heading>
      {data.items.length ? (
        <ul aria-label="Course notifications" style={{ listStyle: "none", margin: 0, padding: 0, border: "1px solid var(--border)", borderRadius: 4 }}>
          {data.items.map((n, i) => (
            <li key={n.id} style={{ padding: "12px 16px", borderTop: i ? "1px solid var(--border)" : undefined, fontWeight: n.read ? 400 : 700 }}>
              <Link href={n.link}>{n.title}</Link>
              <div><Text size="small" color="secondary">{fmtDateTime(n.at)}</Text></div>
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No notifications for this course" message="New assignments, grades and replies for this course appear here." />}
    </>
  );
}
