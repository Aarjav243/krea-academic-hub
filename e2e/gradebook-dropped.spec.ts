import { expect, test, type Page } from "@playwright/test";

// 9.12: "drop lowest" is an optional setting per assignment group. Seed: Meera Iyer has 5.5 and 6.5 (out of 10), so her total starts at 60%.
async function login(page: Page, role: RegExp) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("button", { name: role }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
}

test("a professor can turn on 'ignore the lowest scores' for a group; the total and the Dropped filter follow", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/login");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("Demo data is back to the start.")).toBeVisible({ timeout: 90_000 });

  await login(page, /Log in as Professor/);
  await page.goto("/courses/1351/grades");
  await expect(page.getByRole("heading", { name: "Grades", level: 1 })).toBeVisible({ timeout: 60_000 });
  await page.waitForLoadState("networkidle");
  const meera = page.getByRole("row", { name: /Meera Iyer/ });
  await expect(meera).toContainText("60%"); // off by default

  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Gradebook Settings" }).click();
  await dialog.getByRole("textbox", { name: "Assignments: ignore the lowest scores (0 = off)" }).fill("1");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Gradebook settings saved.")).toBeVisible();
  await expect(meera).toContainText("65%"); // the 5.5 is left out

  await page.getByRole("combobox", { name: "Status" }).click();
  await page.getByRole("option", { name: "Dropped" }).click();
  await expect(meera).toBeVisible();

  // the student sees the same total and a Dropped badge on that score
  await login(page, /Log in as Student/);
  await page.goto("/courses/1351/grades");
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Dropped", { exact: true })).toHaveCount(1, { timeout: 60_000 });
});
