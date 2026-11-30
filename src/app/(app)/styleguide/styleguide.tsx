"use client";

import { useState } from "react";
import { Button, Checkbox, DateField, EmptyState, Heading, KebabMenu, Modal, Pill, RichTextEditor, SimpleSelect, SortableTable, Spinner, Tabs, Tag, Text, TokenField, Tray, useToast } from "@/components/ui";

const PEOPLE = ["Zoya Khan", "Aarav Patel", "Meera Iyer", "Kabir Sinha", "Diya Nair"].map((name, i) => ({ id: i, name, score: [88, 92, 79, 65, 90][i] }));

export default function Styleguide() {
  const toast = useToast();
  const [modal, setModal] = useState(false);
  const [tray, setTray] = useState(false);
  const [tab, setTab] = useState("one");
  const [tokens, setTokens] = useState<string[]>([]);
  const [date, setDate] = useState("");
  const [html, setHtml] = useState("<p>Write here.</p>");
  const [on, setOn] = useState(false);
  const [pick, setPick] = useState("a");
  return (
    <div style={{ padding: 24, maxWidth: 900 }}>
      <Heading level="h1" margin="0 0 medium">Style guide</Heading>

      <Heading level="h2" margin="medium 0 small">Buttons, pills, tags, toggle, spinner</Heading>
      <Button color="primary" onClick={() => toast("Saved.")}>Show a toast</Button>{" "}
      <Button onClick={() => setModal(true)}>Open modal</Button>{" "}
      <Button onClick={() => setTray(true)}>Open tray</Button>{" "}
      <Pill>Draft</Pill> <Tag text="Tag" />
      <div style={{ margin: "12px 0" }}><Checkbox variant="toggle" label="Toggle" checked={on} onChange={() => setOn(!on)} /></div>
      <Spinner renderTitle="Loading" size="x-small" />
      <SimpleSelect renderLabel="Select" value={pick} onChange={(_e, d) => setPick(String(d.value))}>
        <SimpleSelect.Option id="a" value="a">Option A</SimpleSelect.Option>
        <SimpleSelect.Option id="b" value="b">Option B</SimpleSelect.Option>
      </SimpleSelect>

      <Heading level="h2" margin="medium 0 small">Tabs</Heading>
      <Tabs onRequestTabChange={(_e, d) => setTab(String(d.id))}>
        <Tabs.Panel id="one" renderTitle="First" isSelected={tab === "one"}>First tab body</Tabs.Panel>
        <Tabs.Panel id="two" renderTitle="Second" isSelected={tab === "two"}>Second tab body</Tabs.Panel>
      </Tabs>

      <Heading level="h2" margin="medium 0 small">Sortable table with row menu</Heading>
      <SortableTable
        caption="People"
        rows={PEOPLE}
        rowKey={(r) => r.id}
        pageSize={3}
        columns={[
          { id: "name", label: "Name", render: (r) => r.name, sortValue: (r) => r.name },
          { id: "score", label: "Score", render: (r) => r.score, sortValue: (r) => r.score },
          { id: "menu", label: "Actions", render: (r) => <KebabMenu label={`Actions for ${r.name}`} items={[{ label: "Message", onSelect: () => toast(`Messaged ${r.name}`) }]} /> },
        ]}
      />

      <Heading level="h2" margin="medium 0 small">Empty state</Heading>
      <EmptyState title="Nothing here yet" message="Assignments you create will show up here." />

      <Heading level="h2" margin="medium 0 small">Date picker and Assign To</Heading>
      <DateField label="Due" value={date} onChange={setDate} />
      <TokenField label="Assign To" options={["Everyone", "Section A", "Section B", "Meera Iyer"]} value={tokens} onChange={setTokens} />

      <Heading level="h2" margin="medium 0 small">Rich text editor</Heading>
      <RichTextEditor label="Body" value={html} onChange={setHtml} />
      <Text as="p" size="small" color="secondary">Saved HTML: <code data-testid="html">{html}</code></Text>

      <Modal open={modal} onDismiss={() => setModal(false)} label="Example modal" size="small">
        <Modal.Body>This is a modal.</Modal.Body>
        <Modal.Footer><Button onClick={() => setModal(false)}>Close</Button></Modal.Footer>
      </Modal>
      <Tray label="Example tray" open={tray} onDismiss={() => setTray(false)} placement="end" size="small">
        <div style={{ padding: 16 }}><Text as="p">This is a tray.</Text><Button onClick={() => setTray(false)}>Close tray</Button></div>
      </Tray>
    </div>
  );
}
