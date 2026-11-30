"use client";

import { Heading, Pill, Text } from "./ui";
import LinkButton from "./LinkButton";
import { fmtDateTime } from "@/lib/format";
import type { loadPage } from "@/data/pages";
import { cleanHtml } from "@/lib/sanitize";

type Data = Awaited<ReturnType<typeof loadPage>>;

// One page, as a student reads it. Whoever may edit it also gets an Edit button.
export default function PageView({ data }: { data: Data }) {
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 8px", gap: 12 }}>
        <Heading level="h1">{data.title}</Heading>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {data.isStaff && !data.published && <Pill color="info">Unpublished</Pill>}
          {data.frontPage && <Pill>Front Page</Pill>}
          {data.canEdit && <LinkButton href={`/courses/${data.sectionId}/pages/${data.slug}/edit`}>Edit</LinkButton>}
        </div>
      </div>
      <Text size="small" color="secondary">Last edited {fmtDateTime(data.updatedAt)}</Text>
      <div className="rich-text" style={{ marginTop: 16 }} dangerouslySetInnerHTML={{ __html: cleanHtml(data.bodyHtml) }} />
    </>
  );
}
