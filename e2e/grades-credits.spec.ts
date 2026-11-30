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

test("the student sees the mark list, sees a new final grade at once, and opens the credit tracker", async ({ page }) => {
  await reset(page);
  await login(page, /Log in as Student/);
  await page.getByRole("link", { name: "Grades & Credits" }).click();
  const card = page.getByRole("region", { name: "Student details" });
  await expect(card).toContainText("SIASUG2024-117");
  await expect(card).toContainText("Meera Iyer");
  await expect(card).toContainText("Minor: Economics");
  await expect(page.getByText(/^Term 1 Credits : \d+ \| TGPA : \d\.\d\d$/)).toBeVisible();
  await expect(page.getByText(/^Total Credits : \d+ \| CGPA : \d+\.\d\d$/)).toBeVisible();
  await expect(page.getByText("Note: grade points")).toBeVisible();
  const current = page.getByRole("row").filter({ hasText: "DATA202" });
  await expect(current).toContainText("In progress");

  // filters: one term, then one course type
  await page.getByLabel("Filter by term").selectOption({ index: 1 });
  await expect(page.getByRole("region", { name: /^Term \d+$/ })).toHaveCount(1);
  await page.getByLabel("Filter by term").selectOption("");
  await page.getByLabel("Filter by course type").selectOption("Core");
  await expect(page.getByRole("row").filter({ hasText: "KCCS" }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: /\bMinor\b/ })).toHaveCount(0);

  await page.context().clearCookies();
  await login(page, /Log in as Professor/);
  await page.goto("/courses/1351/final-grades");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Letter grade for Meera Iyer").selectOption("A+");
  await page.getByLabel("Trajectory for Meera Iyer").selectOption("OUTSTANDING");
  await page.getByRole("button", { name: /Submit final grades/ }).click();
  await expect(page.getByText("Final grades submitted for 1 student.")).toBeVisible();

  await page.context().clearCookies();
  await login(page, /Log in as Student/);
  await page.goto("/grades-credits");
  const graded = page.getByRole("row").filter({ hasText: "DATA202" });
  await expect(graded).toContainText("A+");
  await expect(graded).toContainText("Outstanding");

  await page.getByRole("link", { name: "Credit tracker" }).click();
  await expect(page.getByRole("heading", { name: "Credit tracker" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Total credits" })).toContainText(/\d+ done/);
  await expect(page.getByRole("region", { name: "Minor" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Core (KCCS)" })).toContainText("Required, not taken");
  await expect(page.getByText("Note: the credit numbers")).toBeVisible();
});

test("staff have no Grades & Credits page of their own", async ({ page }) => {
  await login(page, /Log in as TA/);
  await page.goto("/grades-credits");
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
});

test("the student opens the printable transcript, and a professor cannot", async ({ page }) => {
  await login(page, /Log in as Student/);
  await page.getByRole("link", { name: "Grades & Credits" }).click();
  await page.getByRole("link", { name: "Transcript" }).click();
  await expect(page.getByRole("heading", { name: "Transcript" })).toBeVisible();
  await expect(page.getByText("Roll number: SIASUG2024-117")).toBeVisible();
  await expect(page.getByText(/^Total Credits : \d+ \| CGPA : \d+\.\d\d$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Download transcript (PDF)" })).toBeVisible();

  await page.context().clearCookies();
  await login(page, /Log in as Professor/);
  await page.goto("/grades-credits/transcript");
  await expect(page.getByRole("heading", { name: "Transcript" })).toHaveCount(0);
});
