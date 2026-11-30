"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { A11Y_COOKIE, formatA11y, parseA11y, type A11y } from "@/lib/a11y";

export async function setA11yAction(change: Partial<A11y>) {
  // public: a personal display setting stored in the visitor's own cookie
  const jar = await cookies();
  const now = { ...parseA11y(jar.get(A11Y_COOKIE)?.value), ...change };
  jar.set(A11Y_COOKIE, formatA11y(now), { path: "/", maxAge: 365 * 24 * 3600 });
  revalidatePath("/", "layout");
}
