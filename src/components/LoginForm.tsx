"use client";

import { useActionState } from "react";
import { Alert, Button, Heading, Text, TextInput, View } from "@instructure/ui";
import { demoLoginAction, signInAction, type LoginState } from "@/actions/auth";
import { resetDemoFromLoginAction, type DemoState } from "@/actions/demo";

// `demo` is set by the server page only when DEMO_MODE=1; without it the accounts and the password never reach the browser.
export default function LoginForm({ demo }: { demo: { accounts: { role: string; name: string }[]; password: string } | null }) {
  const [demoState, demoAction, demoPending] = useActionState<LoginState, FormData>(demoLoginAction, {});
  const [formState, formAction, formPending] = useActionState<LoginState, FormData>(signInAction, {});
  const [resetState, resetAction, resetPending] = useActionState<DemoState>(resetDemoFromLoginAction, {});
  const error = demoState.error ?? formState.error;

  return (
    <main style={{ maxWidth: 460, margin: "48px auto", padding: "0 16px" }}>
      <Heading level="h1" margin="0 0 small">Krea Academic Hub</Heading>
      <Alert variant="warning" margin="0 0 medium">
        Demo login, not the real Krea login. All people and data are made up.
      </Alert>
      {error && <Alert variant="error" margin="0 0 medium">{error}</Alert>}
      {resetState.message && <Alert variant="success" margin="0 0 medium">{resetState.message}</Alert>}

      {demo && <View as="section" margin="0 0 large">
        <Heading level="h2" margin="0 0 small">Log in with one click</Heading>
        {demo.accounts.map((a) => (
          <form key={a.role} action={demoAction} style={{ marginBottom: 8 }}>
            <input type="hidden" name="role" value={a.role} />
            <Button type="submit" display="block" textAlign="start" interaction={demoPending ? "disabled" : "enabled"}>
              Log in as {a.role}: {a.name}
            </Button>
          </form>
        ))}
      </View>}

      <View as="section">
        <Heading level="h2" margin="0 0 small">{demo ? "Or use email and password" : "Log in with email and password"}</Heading>
        <form action={formAction}>
          <View as="div" margin="0 0 small">
            <TextInput display="block" layout="stacked" renderLabel="Email" name="email" type="email" defaultValue={formState.email} isRequired autoComplete="username" />
          </View>
          <View as="div" margin="0 0 small">
            <TextInput display="block" layout="stacked" renderLabel="Password" name="password" type="password" isRequired autoComplete="current-password" />
          </View>
          <Button type="submit" color="primary" interaction={formPending ? "disabled" : "enabled"}>Log in</Button>
        </form>
        {demo && <>
          <Text as="p" size="small">Every demo user has the same password: <b>{demo.password}</b></Text>
          <form action={resetAction}>
            <Button type="submit" size="small" interaction={resetPending ? "disabled" : "enabled"}>Reset demo data</Button>
          </form>
        </>}
      </View>
    </main>
  );
}
