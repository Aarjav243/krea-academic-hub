import LoginForm from "@/components/LoginForm";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, demoMode } from "@/lib/demo-accounts";

export default function LoginPage() {
  // public: the login page needs no sign-in
  return <LoginForm demo={demoMode() ? { accounts: DEMO_ACCOUNTS.map(({ role, name }) => ({ role, name })), password: DEMO_PASSWORD } : null} />;
}
