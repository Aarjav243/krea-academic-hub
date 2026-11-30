"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar, Button, Checkbox, EmptyState, Heading, Modal, Pill, ScreenReaderContent, SimpleSelect, SortableTable, Tabs, Text, TextInput, useToast } from "./ui";
import { deleteGroupAction, saveGroupAction } from "@/actions/people";
import { filterPeople, ROLE_LABEL, type Person, type Role } from "@/lib/people";
import type { loadPeople } from "@/data/people";

type Data = Awaited<ReturnType<typeof loadPeople>>;
type Group = Data["groups"][number];

// People: the roster (Everyone) and the Groups tab. Staff add, change and delete groups; a student sees only their own group.
export default function PeopleView({ data }: { data: Data }) {
  const router = useRouter();
  const toast = useToast();
  const { sectionId, isStaff } = data;
  const [q, setQ] = useState("");
  const [role, setRole] = useState<Role | "all">("all");
  const [editing, setEditing] = useState<{ id: number | null; name: string; members: number[] } | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("everyone");

  const students = data.people.filter((p) => p.role === "STUDENT");
  const groupOf = new Map(data.groups.flatMap((g) => g.memberIds.map((m) => [m, g] as const)));
  const rows = filterPeople(data.people, q, role);

  const save = async () => {
    if (!editing) return;
    const r = await saveGroupAction(sectionId, editing.id, editing.name, editing.members);
    if (r.error) return setError(r.error);
    setEditing(null);
    toast("Group saved.");
    router.refresh();
  };
  const remove = async (g: Group) => {
    if (!confirm(`Delete the group "${g.name}"?`)) return;
    const r = await deleteGroupAction(sectionId, g.id);
    if (r.error) return toast(r.error, "error");
    toast("Group deleted.");
    router.refresh();
  };
  const open = (g?: Group) => { setError(""); setEditing({ id: g?.id ?? null, name: g?.name ?? "", members: g?.memberIds ?? [] }); };

  const columns = [
    { id: "name", label: "Name", sortValue: (p: Person) => p.name.toLowerCase(), render: (p: Person) => <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><Avatar name={p.name} size="x-small" />{p.name}</span> },
    ...(isStaff ? [{ id: "email", label: "Email", sortValue: (p: Person) => p.email, render: (p: Person) => p.email }] : []),
    { id: "section", label: "Section", render: () => data.sectionCode },
    { id: "role", label: "Role", sortValue: (p: Person) => ROLE_LABEL[p.role], render: (p: Person) => ROLE_LABEL[p.role] },
  ];

  return (
    <>
      <Heading level="h1" margin="0 0 medium">People</Heading>
      <Tabs onRequestTabChange={(_e, t) => setTab(String(t.id))}>
        <Tabs.Panel id="everyone" renderTitle="Everyone" isSelected={tab === "everyone"} padding="medium 0 0">
          <div style={{ display: "flex", gap: 12, alignItems: "flex-end", margin: "0 0 16px", flexWrap: "wrap" }}>
            <div style={{ width: 280 }}><TextInput type="search" renderLabel={<ScreenReaderContent>Search people</ScreenReaderContent>} placeholder="Search people" value={q} onChange={(_e, v) => setQ(v)} /></div>
            <div style={{ width: 200 }}>
              <SimpleSelect renderLabel={<ScreenReaderContent>Filter by role</ScreenReaderContent>} value={role} onChange={(_e, d) => setRole(String(d.value) as Role | "all")}>
                <SimpleSelect.Option id="r-all" value="all">All roles</SimpleSelect.Option>
                {(["STUDENT", "TA", "TEACHER"] as Role[]).map((r) => <SimpleSelect.Option key={r} id={`r-${r}`} value={r}>{ROLE_LABEL[r]}</SimpleSelect.Option>)}
              </SimpleSelect>
            </div>
          </div>
          {rows.length ? <SortableTable caption="People in this course" columns={columns} rows={rows} rowKey={(p) => p.id} pageSize={25} /> : <EmptyState title="No one found" message="Try a different name or role." />}
        </Tabs.Panel>
        <Tabs.Panel id="groups" renderTitle="Groups" isSelected={tab === "groups"} padding="medium 0 0">
          {isStaff && <div style={{ margin: "0 0 16px" }}><Button color="primary" onClick={() => open()}>+ Group</Button></div>}
          {data.groups.length ? data.groups.map((g) => (
            <div key={g.id} style={{ border: "1px solid var(--border)", borderRadius: 4, padding: 16, margin: "0 0 12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <Heading level="h3">{g.name} <Pill margin="0 0 0 x-small">{g.members.length} {g.members.length === 1 ? "student" : "students"}</Pill></Heading>
                {isStaff && <span style={{ display: "flex", gap: 8 }}><Button size="small" onClick={() => open(g)}>Edit</Button><Button size="small" onClick={() => remove(g)}>Delete</Button></span>}
              </div>
              <Text as="p">{g.members.length ? g.members.map((m) => m.name).join(", ") : "No students yet."}</Text>
            </div>
          )) : <EmptyState title={isStaff ? "No groups yet" : "You are not in a group"} message={isStaff ? "Make groups for projects and teams." : "Your teacher has not put you in a group."} />}
        </Tabs.Panel>
      </Tabs>

      <Modal open={editing != null} onDismiss={() => setEditing(null)} label={editing?.id ? "Edit group" : "New group"} size="small" shouldCloseOnDocumentClick>
        <Modal.Header><Heading level="h2">{editing?.id ? "Edit group" : "New group"}</Heading></Modal.Header>
        <Modal.Body>
          {editing && (
            <>
              <TextInput layout="stacked" renderLabel="Group name" value={editing.name} onChange={(_e, v) => setEditing({ ...editing, name: v })} />
              <Text as="p" weight="bold" lineHeight="double">Students</Text>
              <div style={{ maxHeight: 260, overflowY: "auto" }}>
                {students.map((s) => {
                  const other = groupOf.get(s.id);
                  const taken = other != null && other.id !== editing.id;
                  return (
                    <div key={s.id}>
                      <Checkbox
                        label={taken ? `${s.name} (in ${other.name})` : s.name}
                        checked={editing.members.includes(s.id)}
                        disabled={taken}
                        onChange={(e) => setEditing({ ...editing, members: e.target.checked ? [...editing.members, s.id] : editing.members.filter((m) => m !== s.id) })}
                      />
                    </div>
                  );
                })}
              </div>
              {error && <Text color="danger" as="p" role="alert">{error}</Text>}
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={() => setEditing(null)} margin="0 x-small 0 0">Cancel</Button>
          <Button color="primary" onClick={save}>Save</Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
