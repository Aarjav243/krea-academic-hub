"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Heading, Text, useToast } from "./ui";
import LinkButton from "./LinkButton";
import RubricTable from "./RubricTable";
import { deleteRubricAction } from "@/actions/rubrics";
import type { loadRubric } from "@/data/rubrics";

type Data = Awaited<ReturnType<typeof loadRubric>>;

export default function RubricView({ data }: { data: Data }) {
  const router = useRouter();
  const toast = useToast();
  const base = `/courses/${data.sectionId}/rubrics`;

  const remove = async () => {
    if (!confirm(`Delete the rubric "${data.title}"?`)) return;
    const r = await deleteRubricAction(data.sectionId, data.id);
    if (r.error) return toast(r.error, "error");
    router.push(base);
  };

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 8px", gap: 12 }}>
        <Heading level="h1">{data.title}</Heading>
        <div style={{ display: "flex", gap: 8 }}>
          <LinkButton href={`${base}/${data.id}/edit`}>Edit</LinkButton>
          <Button onClick={remove}>Delete</Button>
        </div>
      </div>
      <Text as="p" color="secondary">{data.points} points possible{data.assessed ? ` · used to assess ${data.assessed} ${data.assessed === 1 ? "submission" : "submissions"}` : ""}</Text>
      <RubricTable title={data.title} criteria={data.criteria} outcomes={data.outcomes} />
      <Heading level="h3" as="h2" margin="large 0 small">Used by</Heading>
      {data.assignments.length ? (
        <ul>{data.assignments.map((a) => <li key={a.id}><Link href={`/courses/${data.sectionId}/assignments/${a.id}`}>{a.title}</Link></li>)}</ul>
      ) : <Text color="secondary">No assignment uses this rubric yet. Pick it in an assignment&apos;s settings.</Text>}
    </>
  );
}
