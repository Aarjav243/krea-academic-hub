import { authorize } from "@/lib/authorize";
import { getToday } from "@/lib/demo-clock";

export async function loadDemoToday() {
  await authorize("demo.clock");
  return getToday();
}
