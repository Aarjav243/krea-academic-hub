"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Heading, IconButton, Pill, Text, useToast } from "./ui";
import { IconStarLightLine, IconStarSolid } from "@instructure/ui";
import { toggleFavoriteAction } from "@/actions/home";
import type { loadAllCourses } from "@/data/courses";

type Data = Awaited<ReturnType<typeof loadAllCourses>>;
type Row = Data["current"][number];
const ROLE = { STUDENT: "Student", TA: "TA", TEACHER: "Teacher" };

function Table({ title, rows }: { title: string; rows: Row[] }) {
  const router = useRouter();
  const [, start] = useTransition();
  const toast = useToast();
  return (
    <section aria-label={title} style={{ margin: "0 0 32px" }}>
      <Heading level="h2" margin="0 0 small">{title}</Heading>
      {rows.length ? (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "2px solid var(--border)" }}>
              <th scope="col" style={{ width: 48 }}><span style={{ position: "absolute", left: -9999 }}>Favourite</span></th>
              <th scope="col">Course</th><th scope="col">Term</th><th scope="col">Enrolled as</th><th scope="col">Published</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.sectionId} style={{ borderBottom: "1px solid var(--border)" }}>
                <td>
                  <IconButton withBackground={false} withBorder={false} screenReaderLabel={`${c.favorite ? "Remove from" : "Add to"} favourites: ${c.name}`}
                    onClick={() => start(async () => { const r = await toggleFavoriteAction(c.sectionId).catch(() => ({ error: "Could not save. Try again." })); if (r.error) toast(r.error, "error"); router.refresh(); })}>
                    {c.favorite ? <IconStarSolid color="warning" /> : <IconStarLightLine />}
                  </IconButton>
                </td>
                <td style={{ padding: "8px 0" }}><Link href={`/courses/${c.sectionId}`} style={{ color: "var(--brand)", fontWeight: 700 }}>{c.name}</Link></td>
                <td>{c.term}</td>
                <td>{ROLE[c.role]}</td>
                <td>{c.published ? "Yes" : <Pill color="info">No</Pill>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <Text color="secondary" as="p">No courses here.</Text>}
    </section>
  );
}

export default function AllCourses({ data }: { data: Data }) {
  return (
    <div style={{ padding: 24 }}>
      <Heading level="h1" margin="0 0 medium">All Courses</Heading>
      <Table title="Current Enrollments" rows={data.current} />
      <Table title="Past Enrollments" rows={data.past} />
      <Table title="Future Enrollments" rows={data.future} />
    </div>
  );
}
