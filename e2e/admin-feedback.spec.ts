import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, role: RegExp) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("button", { name: role }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
}

// Task 9.8: the admin moves a feedback form's opening date; the student sees "Opens ..." and can't answer yet. Only admin gets the tab.
test("admin sets when a feedback form opens, and the student sees it", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/login");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("Demo data is back to the start.")).toBeVisible({ timeout: 60_000 });

  await login(page, /Log in as Admin/);
  await page.getByRole("link", { name: "Admin", exact: true }).click();
  await page.getByRole("navigation", { name: "Admin sections" }).getByRole("link", { name: "Feedback", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/feedback/);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Search courses").fill("DATA202");
  await page.getByRole("button", { name: "Search" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Opening date for DATA202(A)").fill("2026-09-10");
  await page.getByRole("button", { name: "Save date for DATA202(A)" }).click();
  await expect(page.getByText("Opening date saved.")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("row", { name: /DATA202\(A\)/ })).toContainText("Opens: 10 Sep 2026");

  await login(page, /Log in as Student/);
  await page.goto("/feedback");
  await page.waitForLoadState("networkidle");
  await expect(page.getByText(/DATA202\(A\)/).first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Opens 10 Sep 2026")).toBeVisible();

  // a professor gets no Feedback tab and no page
  await login(page, /Log in as Professor/);
  const r = await page.goto("/admin/feedback");
  expect(r?.status()).not.toBe(200);
});
