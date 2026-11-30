"use client";

import { useActionState } from "react";
import { Alert, Button, Heading, Text, View } from "@instructure/ui";
import { resetDemoAction, setDemoDateAction, type DemoState } from "@/actions/demo";

export default function DemoControls({ today }: { today: string }) {
  const [dateState, dateAction, datePending] = useActionState<DemoState, FormData>(setDemoDateAction, {});
  const [resetState, resetAction, resetPending] = useActionState<DemoState>(resetDemoAction, {});
  const note = dateState.error ?? dateState.message ?? resetState.error ?? resetState.message;
  return (
    <>
      <Heading level="h1" margin="0 0 medium">Demo settings</Heading>
      {note && <Alert variant={dateState.error || resetState.error ? "error" : "success"} margin="0 0 medium">{note}</Alert>}
      <View as="section" margin="0 0 large">
        <Heading level="h2" margin="0 0 small">Demo date</Heading>
        <Text as="p">The site treats this as today. Attendance, sessions and registration follow it.</Text>
        <form action={dateAction}>
          <View as="div" margin="0 0 small">
            <label>
              <Text weight="bold">Today is</Text>
              <br />
              <input type="date" name="today" defaultValue={today} required style={{ font: "inherit", padding: "6px 8px", marginTop: 4 }} />
            </label>
          </View>
          <Button type="submit" color="primary" interaction={datePending ? "disabled" : "enabled"}>Save date</Button>
        </form>
      </View>
      <View as="section">
        <Heading level="h2" margin="0 0 small">Reset demo data</Heading>
        <Text as="p">Puts every person, course, grade and record back to the starting state. Takes a few seconds.</Text>
        <form action={resetAction}>
          <Button type="submit" color="danger" interaction={resetPending ? "disabled" : "enabled"}>Reset demo data</Button>
        </form>
      </View>
    </>
  );
}
