"use client";

import Link from "next/link";
import { Heading, Pill, Text } from "./ui";
import { fmtDateTime } from "@/lib/format";
import type { loadCourseHome } from "@/data/course-home";
import { cleanHtml } from "@/lib/sanitize";

type Data = Awaited<ReturnType<typeof loadCourseHome>>;
const box = { border: "1px solid var(--border)", borderRadius: 4, padding: 16, marginBottom: 16 };

// Home page body: the syllabus if the teacher wrote one, otherwise a short note. ponytail: Modules as the home page come with task 3.x.
export function CourseHomeBody({ name, data }: { name: string; data: Data }) {
  return (
    <>
      <Heading level="h1" margin="0 0 small">{name}</Heading>
      {data.syllabusHtml
        ? <div dangerouslySetInnerHTML={{ __html: cleanHtml(data.syllabusHtml) }} />
        : <Text as="p" color="secondary">Welcome to the course. Open Assignments in the menu to see the work for this course.</Text>}
      <section aria-label="Recent announcements" style={{ marginTop: 24 }}>
        <Heading level="h3" as="h2" margin="0 0 small">Recent announcements</Heading>
        {data.announcements.length ? (
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {data.announcements.map((a) => (
              <li key={a.id} style={{ margin: "0 0 8px" }}>
                <Link href={`/courses/${data.sectionId}/announcements/${a.id}`} style={{ color: "var(--brand)", fontWeight: a.unread ? 700 : 400 }}>{a.title}</Link>{" "}
                <Text size="small" color="secondary">{fmtDateTime(a.postAt)}</Text>
              </li>
            ))}
          </ul>
        ) : <Text color="secondary">No announcements yet.</Text>}
      </section>
    </>
  );
}

// The right sidebar: Course Status (teachers), To-Do or Needs grading, links, and a mini calendar for the month.
export function CourseHomeSidebar({ data }: { data: Data }) {
  const { calendar: c } = data;
  return (
    <>
      {data.canEdit && (
        <section aria-label="Course Status" style={box}>
          <Heading level="h3" as="h2" margin="0 0 small">Course Status</Heading>
          <Pill color={data.published ? "success" : "info"}>{data.published ? "Published" : "Unpublished"}</Pill>
        </section>
      )}
      <section aria-label="To Do" style={box}>
        <Heading level="h3" as="h2" margin="0 0 small">{data.canEdit ? "Needs grading" : "To Do"}</Heading>
        {data.canEdit ? (
          data.toGrade.length ? data.toGrade.map((g) => (
            <div key={g.id} style={{ margin: "0 0 8px" }}>
              <Link href={`/courses/${g.sectionId}/gradebook/speed_grader?assignment=${g.id}`} style={{ color: "var(--brand)", fontWeight: 700 }}>{g.title}</Link>
              <div><Text size="small" color="secondary">{g.count} waiting for a grade</Text></div>
            </div>
          )) : <Text color="secondary">Nothing is waiting for a grade.</Text>
        ) : data.todo.length ? data.todo.map((i) => (
          <div key={i.id} style={{ margin: "0 0 8px" }}>
            <Link href={`/courses/${i.sectionId}/assignments/${i.id}`} style={{ color: "var(--brand)", fontWeight: 700 }}>{i.title}</Link>
            <div><Text size="small" color="secondary">{i.dueAt ? `Due ${fmtDateTime(i.dueAt)}` : "No due date"} · {i.points} pts</Text></div>
          </div>
        )) : <Text color="secondary">Nothing for now.</Text>}
      </section>
      <section aria-label="Links" style={box}>
        <div><Link href={`/courses/${data.sectionId}/stream`}>View Course Stream</Link></div>
        <div><Link href={`/courses/${data.sectionId}/notifications`}>View Course Notifications</Link></div>
      </section>
      <MiniCalendar c={c} />
    </>
  );
}

// A month with today in blue and the days that have work due underlined. Also used by the Syllabus page.
export function MiniCalendar({ c }: { c: Data["calendar"] }) {
  return (
  <section aria-label="Mini calendar" style={box}>
    <Text weight="bold" as="p">{c.label}</Text>
    <table style={{ width: "100%", textAlign: "center", fontSize: 13 }}>
      <thead><tr>{["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <th key={i} scope="col" style={{ fontWeight: 400, color: "var(--muted)" }}>{d}</th>)}</tr></thead>
      <tbody>
        {c.weeks.map((w, i) => (
          <tr key={i}>
            {w.map((d, j) => (
              <td key={j} style={{ padding: 2 }}>
                {d != null && (
                  <span aria-label={`${d}${d === c.today ? " (today)" : ""}${c.dueDays.includes(d) ? ", work due" : ""}`}
                    style={{ display: "inline-block", width: 24, height: 24, lineHeight: "24px", borderRadius: 12, background: d === c.today ? "#2B5A9A" : "transparent", color: d === c.today ? "#fff" : "inherit", fontWeight: c.dueDays.includes(d) ? 700 : 400, textDecoration: c.dueDays.includes(d) ? "underline" : "none" }}>{d}</span>
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
    <Text size="x-small" color="secondary">Underlined days have work due.</Text>
  </section>
  );
}
