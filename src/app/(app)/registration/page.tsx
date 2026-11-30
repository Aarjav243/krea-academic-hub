import { Text } from "@/components/ui";
import RegistrationView from "@/components/RegistrationView";
import { loadRegistration } from "@/data/registration";

export default async function RegistrationPage() {
  const data = await loadRegistration();
  return <main className="min-h-full bg-soft p-6">{data ? <><RegistrationView data={data} /><Text as="p" size="small" color="secondary">Note: the credit limits (16, up to 20 twice) and the add/drop window are still to be checked against the official handbook.</Text></> : <p>Registration is not open for any term right now.</p>}</main>;
}
