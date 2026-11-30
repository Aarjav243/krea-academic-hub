import { loadShell } from "@/data/shell";
import Styleguide from "./styleguide";

// Every shared component on one page, so they can be seen and tested. The people and names are made up.
export default async function Page() {
  await loadShell(); // signed in only
  return <Styleguide />;
}
