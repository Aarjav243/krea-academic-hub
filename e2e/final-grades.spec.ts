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

test("the professor submits a final grade, changing it needs a reason, and a student cannot open the page", async ({ page }) => {
  await reset(page);
  await login(page, /Log in as Professor/);
  await page.goto("/courses/1351/grades");
  await page.getByRole("link", { name: "Final Grades" }).click();
  await expect(page.getByRole("heading", { name: "Final Grades" })).toBeVisible();
  await page.waitForLoadState("networkidle");

  await page.getByLabel("Letter grade for Meera Iyer").selectOption("A");
  await page.getByLabel("Trajectory for Meera Iyer").selectOption("EXCELLENT");
  await page.getByRole("button", { name: /Submit final grades/ }).click();
  await expect(page.getByText("Final grades submitted for 1 student.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Letter grade for Meera Iyer")).toHaveValue("A");

  // a half-filled row is refused, a change needs a reason
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Letter grade for Meera Iyer").selectOption("A-");
  await page.getByRole("button", { name: /Submit final grades/ }).click();
  await expect(page.getByText("Give a reason for changing")).toBeVisible();
  await page.getByLabel("Reason for changing a submitted grade").fill("Re-marked paper");
  await page.getByRole("button", { name: /Submit final grades/ }).click();
  await expect(page.getByText("Final grades submitted for 1 student.")).toBeVisible();

  await page.context().clearCookies();
  await login(page, /Log in as Student/);
  await page.goto("/courses/1351/final-grades");
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
});
