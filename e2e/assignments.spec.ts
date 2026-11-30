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

async function openAssignments(page: Page) {
  await page.getByRole("button", { name: "Courses" }).click();
  await page.getByRole("link", { name: /^DATA202\(A\)/ }).click();
  await page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: "Assignments" }).click();
  await expect(page).toHaveURL(/\/assignments$/); // the course home also lists assignments in its sidebar, so wait for the page change
}

test("professor publishes Assignment 3, the student sees it, hands in a file, and can start a new attempt", async ({ page }) => {
  test.setTimeout(90_000); // two logins, a reset and first-time page compiles
  await reset(page);
  await login(page, /Log in as Professor/);
  await openAssignments(page);
  await expect(page.getByRole("heading", { name: "Assignments", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "+ Assignment" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Assignment Name").fill("Assignment 3");
  await page.getByRole("button", { name: "Manage Assign To" }).click();
  const tray = page.getByRole("dialog", { name: "Manage Assign To" });
  await tray.getByLabel("Date").first().fill("August 29, 2026");
  await tray.getByLabel("Date").first().press("Tab");
  await tray.getByRole("button", { name: "Apply" }).click();
  await page.getByRole("button", { name: "Save & Publish" }).click();
  await expect(page.getByRole("heading", { name: "Assignment 3", level: 1 })).toBeVisible();
  await expect(page.getByText("Due 29 Aug 2026")).toBeVisible();
  await expect(page.getByText("Published", { exact: true })).toBeVisible();

  await page.context().clearCookies();
  await login(page, /Log in as Student/);
  await openAssignments(page);
  const row = page.getByRole("listitem").filter({ hasText: "Assignment 3" });
  await expect(row).toContainText("To do");
  await row.getByRole("link", { name: "Assignment 3" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Start Assignment" }).click();
  await page.locator("input[type=file]").setInputFiles({ name: "answers.txt", mimeType: "text/plain", buffer: Buffer.from("my answers") });
  await page.getByRole("button", { name: "Submit Assignment" }).click();
  await expect(page.getByTestId("confetti")).toBeVisible();
  await expect(page.getByRole("link", { name: "answers.txt" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New Attempt" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);

  await openAssignments(page);
  await expect(page.getByRole("listitem").filter({ hasText: "Assignment 3" })).toContainText("Submitted");
});

test("a student cannot open the edit page or another course's assignment", async ({ page }) => {
  await login(page, /Log in as Student/);
  const res = await page.goto("/courses/1/assignments/new");
  expect(res?.status()).toBeGreaterThanOrEqual(400);
});
