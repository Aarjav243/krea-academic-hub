import { expect, test, type Page } from "@playwright/test";

// Task 9.5: staff see "Not eligible for final exam" in the gradebook for a student below 75% (found through the admin report).
async function login(page: Page, role: RegExp) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("button", { name: role }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
}

test("the gradebook warns when staff enter a score for a student below 75%", async ({ page }) => {
  test.setTimeout(240_000);
  await login(page, /Log in as Admin/);

  // first student in the "below 75%" report, and the course they are below in
  await page.goto("/admin/reports");
  await page.waitForLoadState("networkidle");
  const first = page.getByRole("row").filter({ has: page.locator('a[href$="/attendance"]') }).first();
  await expect(first).toBeVisible({ timeout: 60_000 });
  const name = (await first.getByRole("rowheader").or(first.getByRole("cell")).first().innerText()).split("\n")[0].trim();
  const href = (await first.locator('a[href$="/attendance"]').getAttribute("href"))!;

  await page.goto(href.replace(/\/attendance$/, "/grades"));
  await expect(page.getByRole("heading", { name: "Grades", level: 1 })).toBeVisible({ timeout: 60_000 });
  await page.waitForLoadState("networkidle");
  const row = page.getByRole("row", { name: new RegExp(name) });
  await expect(row).toContainText("Not eligible");
  await row.getByRole("button", { name: /Grade$/ }).first().click();
  await expect(page.getByRole("dialog")).toContainText("Not eligible for final exam");

  // an eligible student gets no warning (Meera has one absence in DATA202 A)
  await login(page, /Log in as Professor/);
  await page.goto("/courses/1351/grades");
  await page.waitForLoadState("networkidle");
  const meera = page.getByRole("row", { name: /Meera Iyer/ });
  await expect(meera).not.toContainText("Not eligible");
  await meera.getByRole("button", { name: /Grade$/ }).first().click();
  await expect(page.getByRole("dialog")).not.toContainText("Not eligible");
});
