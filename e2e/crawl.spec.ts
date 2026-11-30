// Task 7.2 / 7.3 / 7.4 / 7.5: open every reachable screen for each role and list what is wrong.
// Read-only (GET only), so it needs no reset. Best run against a production build:
//   npm run build; npx next start -p 4312   then   $env:PORT="4312"; npx playwright test crawl
// PHONE=1 uses a 390 px window and checks there is no sideways scroll; PERF=1 fails pages slower than 1.5 s.
import { expect, test, type Page } from "@playwright/test";

const ROLES = ["Student", "Professor", "TA", "HOD", "Admin"];
const PHONE = !!process.env.PHONE;
const PERF = !!process.env.PERF;
const MAX_PAGES = 160;
const SKIP = /\/(login|logout|export|feed)\b|\/files\/\d+$|\/take$|\/studio$|\/bigbluebutton\/\d+$|speed_grader/;

if (PHONE) test.use({ viewport: { width: 390, height: 844 } });

// One page per link shape: ids become :n, so we open one course, one assignment and so on.
const shape = (u: URL) => u.pathname.replace(/\d+/g, ":n") + "?" + [...u.searchParams.keys()].sort().join("&");

async function crawl(page: Page) {
  const problems: string[] = [];
  const times: [number, string][] = [];
  let current = "";
  page.on("pageerror", (e) => problems.push(`${current}: script error: ${e.message.slice(0, 120)}`));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && problems.push(`${current}: console error: ${m.text().slice(0, 120)}`));
  page.on("request", (r) => { const h = new URL(r.url()).hostname; if (!/^(localhost|127\.0\.0\.1)$/.test(h) && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) problems.push(`${current}: outside request ${r.url().slice(0, 80)}`); });

  const seen = new Set<string>();
  const queue = ["/"];
  while (queue.length && seen.size < MAX_PAGES) {
    const path = queue.shift()!;
    const key = shape(new URL(path, "http://x"));
    if (seen.has(key)) continue;
    seen.add(key);
    current = path;
    const t0 = Date.now();
    const res = await page.goto(path, { waitUntil: "load" });
    const ms = Date.now() - t0; // time to the load event, before the idle wait
    await page.waitForLoadState("networkidle").catch(() => {});
    times.push([ms, path]);
    const status = res?.status() ?? 0;
    if (status >= 400) { problems.push(`${path}: HTTP ${status}`); continue; }
    if (new URL(page.url()).pathname === "/login") { problems.push(`${path}: sent to login`); continue; }
    const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    if (/built in a later step|coming soon/i.test(text)) problems.push(`${path}: placeholder page`);
    if (/Application error|Unhandled Runtime Error|This page couldn.t load|something went wrong/i.test(text)) problems.push(`${path}: error page`);
    if (/Not found$|404/.test(text.slice(0, 200)) && !/\d{3,}/.test(text.slice(0, 60))) problems.push(`${path}: not found?`);
    if ((await page.locator("main, [role=main]").first().innerText().catch(() => text)).trim().length < 20) problems.push(`${path}: empty page`);
    if (PERF && ms > 1500) problems.push(`${path}: slow ${ms} ms`);
    if (PHONE) {
      const over = await page.evaluate(() => {
        const m = document.querySelector("main");
        const doc = document.documentElement.scrollWidth - window.innerWidth;
        const inner = m ? m.scrollWidth - m.clientWidth : 0;
        const right = m ? m.getBoundingClientRect().right : window.innerWidth;
        // Skip boxes that sit inside a scrolling parent (a wide table that scrolls inside itself is fine).
        const clipped = (e: Element) => { for (let a = e.parentElement; a && a !== m; a = a.parentElement) if (getComputedStyle(a).overflowX !== "visible") return true; return false; };
        const wide = [...document.querySelectorAll("main *")].find((e) => e.getBoundingClientRect().right > right + 1 && !clipped(e));
        return { n: Math.max(doc, inner), why: `doc ${doc}, main ${inner}, first wide: ${wide ? wide.tagName.toLowerCase() + "." + String(wide.className).slice(0, 40) : "-"}` };
      });
      if (over.n > 1) problems.push(`${path}: sideways scroll by ${over.n}px (${over.why})`);
    }
    const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")!).filter((h) => h.startsWith("/") && !h.startsWith("//")));
    for (const h of hrefs) {
      const u = new URL(h, "http://x");
      if (!SKIP.test(u.pathname)) queue.push(u.pathname + u.search);
    }
  }
  const slow = times.sort((a, b) => b[0] - a[0]).slice(0, 8).map(([ms, p]) => `${ms} ms ${p}`);
  console.log(`pages opened: ${seen.size}\nslowest:\n${slow.join("\n")}`);
  return problems;
}

for (const role of ROLES) {
  test(`crawl as ${role}${PHONE ? " (phone)" : ""}`, async ({ page }) => {
    test.setTimeout(30 * 60_000);
    await page.goto("/login");
    await page.getByRole("button", { name: new RegExp(`Log in as ${role}`) }).click();
    await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible({ timeout: 60_000 });
    const problems = await crawl(page);
    expect(problems, problems.join("\n")).toEqual([]);
  });
}
