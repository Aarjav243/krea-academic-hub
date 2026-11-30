import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, role: RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name: role }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
}

async function reset(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("Demo data is back to the start.")).toBeVisible({ timeout: 30_000 });
}

const register = async (page: Page, label: string) => {
  await page.getByRole("button", { name: `Register ${label}`, exact: true }).click();
  await expect(page.getByText(`Registered for ${label}.`)).toBeVisible();
};

test("student registers, sees an overload, is stopped at 20 credits, and the rules explain themselves", async ({ page }) => {
  await reset(page);
  await login(page, /Log in as Student/);
  await page.getByRole("link", { name: "Registration" }).click();
  await expect(page.getByRole("heading", { name: /^Registration/ })).toBeVisible();
  await page.waitForLoadState("networkidle");
  const mine = page.getByRole("region", { name: "My registration" });
  await expect(mine).toContainText("0 of 16 credits");

  // the rules are shown on the row before anyone clicks
  const row = (label: string) => page.getByRole("row").filter({ hasText: label });
  await expect(row("ARTS202(A)")).toContainText("Pass ARTS101 first.");
  await expect(page.getByRole("button", { name: "Register ARTS202(A)" })).toBeDisabled();
  await expect(row("BIOL110(A)")).toContainText("already passed");
  await expect(row("BIOL206(A)")).toContainText("Met: BIOL110"); // the prerequisite is met

  for (const label of ["BIOL206(A)", "BIOL101(A)", "BIOL102(A)", "BUSI110(A)"]) await register(page, label);
  await expect(mine).toContainText("16 of 16 credits");
  await expect(mine.getByText("Overload", { exact: true })).toHaveCount(0);
  await register(page, "ARTS110(A)");
  await expect(mine).toContainText("20 of 16 credits");
  await expect(mine.getByText("Overload", { exact: true })).toBeVisible();
  await expect(mine).toContainText("uses one of your 2 overload trimesters");
  await expect(row("BUSI204(A)")).toContainText("The most you can take in one trimester is 20");

  // the filters narrow the catalogue
  await page.getByLabel("Search courses").fill("BIOL206");
  await expect(page.getByRole("button", { name: "Register BIOL101(A)" })).toHaveCount(0);

  await mine.getByRole("button", { name: "Drop ARTS110(A)" }).click();
  await expect(page.getByText("Dropped ARTS110(A).")).toBeVisible();
  await expect(mine).toContainText("16 of 16 credits");
  await expect(mine.getByText("Overload", { exact: true })).toHaveCount(0);

  // a registered next-term course is not "in progress" in Grades & Credits yet
  await page.goto("/grades-credits");
  await expect(page.getByText("BIOL206")).toHaveCount(0);
});

test("one course is Full: its row shows 0 seats left and Register is blocked", async ({ page }) => {
  await reset(page);
  await login(page, /Log in as Student/);
  await page.goto("/registration");
  await page.waitForLoadState("networkidle");
  const full = page.getByRole("row").filter({ hasText: "This section is full (3 of 3 seats taken)." });
  await expect(full).toHaveCount(1);
  await expect(full).toContainText("0 of 3");
  await expect(full.getByRole("button", { name: /^Register / })).toBeDisabled();
});

test("admin sets the window; after it only the admin can add a student, with a reason, and it is logged", async ({ page }) => {
  await reset(page);
  await login(page, /Log in as Admin/);
  await page.goto("/admin/registration");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Closes (last day included)").fill("2026-08-20");
  await page.getByRole("button", { name: "Save window" }).click();
  await expect(page.getByText("Registration window saved.")).toBeVisible();
  await page.getByLabel("Closes (last day included)").fill("2026-08-10"); // before it opens
  await page.getByRole("button", { name: "Save window" }).click();
  await expect(page.getByText("The window must open before it closes.")).toBeVisible();

  const codes = await page.locator("#sections option").evaluateAll((os) => os.map((o) => o.getAttribute("value") ?? ""));
  const code = codes.find((c) => c.startsWith("BIOL206_"))!;
  await page.getByLabel("Roll number").fill("SIASUG2024-117");
  await page.getByLabel("Section code").fill(code);
  await page.getByRole("button", { name: "Save change" }).click(); // the reason box is required, so the browser stops it
  await expect(page.getByText("Enrolment changed and logged.")).toHaveCount(0);
  await page.getByLabel("Reason").fill("Late approval by the dean");
  await page.getByRole("button", { name: "Save change" }).click();
  await expect(page.getByText("Enrolment changed and logged.")).toBeVisible();
  const recent = page.getByRole("region", { name: "Recent changes" });
  await expect(recent).toContainText("Added: Meera Iyer");
  await expect(recent).toContainText("Late approval by the dean");

  await page.context().clearCookies();
  await login(page, /Log in as Student/);
  await page.goto("/registration");
  await expect(page.getByRole("status")).toContainText("Registration is closed");
  const mine = page.getByRole("region", { name: "My registration" });
  await expect(mine).toContainText("BIOL206(A)");
  await expect(mine.getByRole("button", { name: "Drop BIOL206(A)" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Register BIOL101(A)" })).toBeDisabled();
});

test("timetable: a student's week and day, and a professor's classes", async ({ page }) => {
  await login(page, /Log in as Student/);
  await page.getByRole("link", { name: "Timetable" }).click();
  await expect(page.getByRole("heading", { name: "Timetable" })).toBeVisible();
  const wed = page.getByRole("region", { name: "Wed, 26 Aug 2026" });
  await expect(wed).toContainText(/[1-9]\d* classes?/);
  await expect(wed.getByRole("listitem").first()).toContainText(/\d\d:\d\d–\d\d:\d\d/);
  await page.getByRole("link", { name: "Day", exact: true }).click();
  await expect(page).toHaveURL(/view=day/);
  await expect(page.getByRole("region")).toHaveCount(1);
  await page.getByRole("link", { name: "Next" }).click();
  await expect(page.getByRole("region", { name: "Thu, 27 Aug 2026" })).toBeVisible();

  await page.context().clearCookies();
  await login(page, /Log in as Professor/);
  await page.goto("/timetable");
  await expect(page.getByRole("region", { name: /^(Mon|Tue|Wed|Thu|Fri),/ }).getByRole("listitem").first()).toBeVisible();
});
