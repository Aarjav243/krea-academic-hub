"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, EmptyState, Heading, KebabMenu, Modal, Pill, SimpleSelect, SortableTable, Text, useToast } from "./ui";
import LinkButton from "./LinkButton";
import { deletePageAction, setHomePageAction, setPageFlagsAction } from "@/actions/pages";
import { fmtDateTime } from "@/lib/format";
import { EDITORS, HOME_PAGES } from "@/lib/pages";
import type { loadPages } from "@/data/pages";

type Data = Awaited<ReturnType<typeof loadPages>>;
type Row = Data["pages"][number];
type Result = { error?: string };

const editorText = (k: string) => EDITORS.find(([v]) => v === k)?.[1] ?? k;

// The Pages index: a sortable table; teachers get "+ Page", "Choose Home Page" and a menu on every row.
export default function PagesView({ data }: { data: Data }) {
  const router = useRouter();
  const toast = useToast();
  const { sectionId, isStaff } = data;
  const [chooser, setChooser] = useState(false);
  const [home, setHome] = useState(data.homePage as string);
  const [error, setError] = useState("");

  const act = async (work: Promise<Result>, done: string) => {
    const r = await work;
    if (r.error) return toast(r.error, "error");
    toast(done);
    router.refresh();
  };
  const saveHome = async () => {
    const r = await setHomePageAction(sectionId, home);
    if (r.error) return setError(r.error);
    setChooser(false);
    setError("");
    toast("Home page saved.");
    router.refresh();
  };

  const columns = [
    {
      id: "title", label: "Title", sortValue: (p: Row) => p.title.toLowerCase(),
      render: (p: Row) => (
        <>
          <Link href={`/courses/${sectionId}/pages/${p.slug}`} style={{ color: "var(--brand)", fontWeight: 700 }}>{p.title}</Link>
          {p.frontPage && <Pill margin="0 0 0 x-small">Front Page</Pill>}
        </>
      ),
    },
    ...(isStaff ? [
      { id: "editable", label: "Can be edited by", sortValue: (p: Row) => p.editableBy, render: (p: Row) => editorText(p.editableBy) },
      {
        id: "status", label: "Status", sortValue: (p: Row) => (p.published ? 1 : 0),
        render: (p: Row) => (p.published ? <Pill color="success">{p.publishAt ? `Publishes ${fmtDateTime(p.publishAt)}` : "Published"}</Pill> : <Pill color="info">Unpublished</Pill>),
      },
    ] : []),
    { id: "updated", label: "Last edited", sortValue: (p: Row) => p.updatedAt.getTime(), render: (p: Row) => fmtDateTime(p.updatedAt) },
    ...(isStaff ? [{
      id: "actions", label: "Actions",
      render: (p: Row) => (
        <KebabMenu label={`Manage ${p.title}`} items={[
          { label: "Edit", onSelect: () => router.push(`/courses/${sectionId}/pages/${p.slug}/edit`) },
          ...(p.frontPage ? [] : [{ label: p.published ? "Unpublish" : "Publish", onSelect: () => act(setPageFlagsAction(sectionId, p.id, { published: !p.published }), p.published ? "Page unpublished." : "Page published.") }]),
          { label: p.frontPage ? "Not the front page" : "Use as Front Page", onSelect: () => act(setPageFlagsAction(sectionId, p.id, { frontPage: !p.frontPage }), p.frontPage ? "Front page removed." : "Front page set.") },
          { label: "Delete", onSelect: () => { if (confirm(`Delete "${p.title}"? It also leaves every module it is in.`)) act(deletePageAction(sectionId, p.id), "Page deleted."); } },
        ]} />
      ),
    }] : []),
  ];

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 16px" }}>
        <Heading level="h1">Pages</Heading>
        {isStaff && (
          <div style={{ display: "flex", gap: 8 }}>
            <Button onClick={() => { setHome(data.homePage); setChooser(true); }}>Choose Home Page</Button>
            <LinkButton href={`/courses/${sectionId}/pages/new`}>+ Page</LinkButton>
          </div>
        )}
      </div>
      {data.pages.length
        ? <SortableTable caption="Pages" columns={columns} rows={data.pages} rowKey={(p) => p.id} />
        : <EmptyState title="No pages yet" message={isStaff ? "Add a page for notes, readings or a course guide." : "Your teacher has not published any pages."} />}
      <Modal open={chooser} onDismiss={() => setChooser(false)} label="Choose Home Page" size="small" shouldCloseOnDocumentClick>
        <Modal.Header><Heading level="h2">Choose Home Page</Heading></Modal.Header>
        <Modal.Body>
          <Text as="p" color="secondary">This is what students see when they open the course.</Text>
          <SimpleSelect renderLabel="Course home page" value={home} onChange={(_e, d) => setHome(String(d.value))}>
            {HOME_PAGES.map(([k, label]) => <SimpleSelect.Option key={k} id={`home-${k}`} value={k} isDisabled={k === "front" && !data.hasFront}>{`${label}${k === "front" && !data.hasFront ? " (no front page yet)" : ""}`}</SimpleSelect.Option>)}
          </SimpleSelect>
          {error && <Text color="danger" as="p" role="alert">{error}</Text>}
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={() => setChooser(false)} margin="0 x-small 0 0">Cancel</Button>
          <Button color="primary" onClick={saveHome}>Save</Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
