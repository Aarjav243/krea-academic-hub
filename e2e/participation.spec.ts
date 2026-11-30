import { expect, test, type Page } from "@playwright/test";

// Task 9.4: the optional hand-typed Participation column, on DATA202(A) with made-up data.
// Seed fact: Meera Iyer has Assignment 1 = 5.5 and Assignment 2 = 6.5 (each out of 10), so her total starts at 60%.
async function login(page: Page, role: RegExp) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("button", { name: role }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
}

test("a teacher adds a Participation column and types a mark; the student sees it and has nothing to hand in", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/login");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("Demo data is back to the start.")).toBeVisible({ timeout: 90_000 });

  await login(page, /Log in as Professor/);
  await page.goto("/courses/1351/grades");
  await expect(page.getByRole("heading", { name: "Grades", level: 1 })).toBeVisible({ timeout: 60_000 });
  await page.waitForLoadState("networkidle");

  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Add Participation" }).click();
  await dialog.getByRole("textbox", { name: "Points" }).fill("10");
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText("Participation column added.")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: "Add Participation" })).toHaveCount(0);

  await page.getByRole("button", { name: /^Meera Iyer, Participation: –/ }).click();
  await dialog.getByRole("textbox", { name: /^Score/ }).fill("8");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Grade saved.")).toBeVisible();
  await expect(page.getByRole("row", { name: /Meera Iyer/ })).toContainText("66.67%"); // (5.5 + 6.5 + 8) / 30

  await login(page, /Log in as Student/);
  await page.goto("/courses/1351/grades");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("link", { name: "Participation" })).toBeVisible({ timeout: 60_000 });
  await page.getByRole("link", { name: "Participation" }).click();
  await expect(page.getByText("Nothing to hand in.")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: "Start Assignment" })).toHaveCount(0);
});
