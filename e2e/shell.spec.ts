import { expect, test } from "@playwright/test";

async function login(page: import("@playwright/test").Page, role: RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name: role }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
}

test("student: Courses tray lists this term's courses, course page has the menu without hidden items", async ({ page }) => {
  await login(page, /Log in as Student/);
  await page.getByRole("button", { name: "Courses" }).click();
  const link = page.getByRole("link", { name: /^DATA202\(A\) - .*\(4-Credits\)/ });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: "Grades" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: "Outcomes" })).toHaveCount(0);
  await page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: "Grades" }).click();
  await expect(page.getByRole("heading", { name: "Grades" })).toBeVisible();
});

test("teacher sees hidden items with an eye-slash", async ({ page }) => {
  await login(page, /Log in as Professor/);
  await page.getByRole("button", { name: "Courses" }).click();
  await page.getByRole("link", { name: /^DATA202\(A\)/ }).click();
  await expect(page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: "Outcomes" })).toBeVisible();
  await expect(page.getByTitle("Hidden from students").first()).toBeVisible();
});

test("dyslexia font switch works and stays after a reload", async ({ page }) => {
  await login(page, /Log in as Student/);
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByText("Dyslexia-friendly font").click();
  await expect(page.locator("html")).toHaveAttribute("data-dyslexia", "true");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-dyslexia", "true");
});

test("high contrast switch changes the page colours", async ({ page }) => {
  await login(page, /Log in as Student/);
  const before = await page.locator("nav[aria-label='Main navigation']").evaluate((n) => getComputedStyle(n).backgroundColor);
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByText("High contrast").click();
  await expect.poll(() => page.locator("nav[aria-label='Main navigation']").evaluate((n) => getComputedStyle(n).backgroundColor)).not.toBe(before);
});

test("phone: the rail hides behind a Menu button and closes after a page change", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, /Log in as Student/);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav).toBeHidden();
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(nav).toBeVisible();
  await nav.getByRole("link", { name: "Calendar" }).click();
  await expect(page).toHaveURL(/\/calendar/);
  await expect(nav).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
