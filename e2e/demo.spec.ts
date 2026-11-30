import { expect, test } from "@playwright/test";

test.describe.configure({ mode: "serial" });

test("Reset on the login page works, takes 10 s or less, and login still works after", async ({ page }) => {
  await page.goto("/login");
  const t0 = Date.now();
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("Demo data is back to the start.")).toBeVisible({ timeout: 10_000 });
  expect(Date.now() - t0).toBeLessThanOrEqual(10_000);
  await page.getByRole("button", { name: /Log in as Student/ }).click();
  await page.getByRole("button", { name: "Account" }).click(); // the name is shown in the Account tray
  await expect(page.getByText("Meera Iyer", { exact: true })).toBeVisible();
});

test("a student cannot open the demo settings page", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /Log in as Student/ }).click();
  await page.getByRole("button", { name: "Account" }).click(); // the name is shown in the Account tray
  await expect(page.getByText("Meera Iyer", { exact: true })).toBeVisible();
  await page.goto("/admin/demo");
  await expect(page.getByRole("heading", { name: "Demo settings" })).toHaveCount(0);
});

test("admin changes the demo date, and a reset puts it back", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /Log in as Admin/ }).click();
  await page.getByRole("button", { name: "Account" }).click(); // the name is shown in the Account tray
  await expect(page.getByText("Rahul Verma", { exact: true })).toBeVisible();
  await page.goto("/admin/demo");
  await expect(page.getByLabel("Today is")).toHaveValue("2026-08-26");
  await page.getByLabel("Today is").fill("2026-08-27");
  await page.getByRole("button", { name: "Save date" }).click();
  await expect(page.getByText("Demo date is now 2026-08-27.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Today is")).toHaveValue("2026-08-27");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("Demo data is back to the start.")).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await expect(page.getByLabel("Today is")).toHaveValue("2026-08-26");
});
