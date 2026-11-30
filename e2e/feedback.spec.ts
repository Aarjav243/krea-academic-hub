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

test("student gets a reminder, sends feedback once from the Feedback page and from the course tab", async ({ page }) => {
  await reset(page);
  await login(page, /Log in as Student/);
  await page.getByRole("button", { name: "Notifications" }).click();
  await expect(page.getByText(/Course feedback is open for/).first()).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: "Feedback", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Course feedback" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  const forms = page.getByRole("form");
  const first = forms.first();
  await first.getByRole("button", { name: "Send feedback" }).click(); // the ratings are required, so the browser stops it
  await expect(page.getByText(/Feedback for .* was sent/)).toHaveCount(0);
  for (const q of ["The teaching was clear", "The course was well organised", "The classes kept me engaged", "Grading was fair and feedback was useful", "Overall, I would recommend this course"]) {
    await first.getByRole("group", { name: q }).getByLabel("5", { exact: true }).check();
  }
  await first.getByLabel("Comments (optional)").fill("Clear and well paced.");
  const before = await forms.count();
  const other = ((await forms.nth(1).getAttribute("aria-label")) ?? "").replace("Feedback for ", "").split("(")[0]; // a course that is still unsent
  await first.getByRole("button", { name: "Send feedback" }).click();
  await expect(page.getByText("Sent", { exact: true }).first()).toBeVisible();
  await expect(forms).toHaveCount(before - 1);

  // the same form on the course's Feedback tab (another course)
  await page.goto("/attendance");
  await page.waitForLoadState("networkidle");
  await page.locator('a[href^="/attendance/"]', { hasText: other }).first().click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("tab", { name: "Feedback" }).click();
  await expect(page.getByText("The feedback form is open. It is optional.")).toBeVisible();
  await expect(page.getByRole("form")).toHaveCount(1);
});

test("admin sees averages, bars and shuffled comments; a professor's current course waits for final grades", async ({ page }) => {
  await login(page, /Log in as Admin/);
  await page.goto("/feedback");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Search courses").fill("DATA202");
  await page.getByRole("link", { name: /^Results for DATA202/ }).first().click();
  await expect(page.getByText(/^\d+ responses$/)).toBeVisible();
  await expect(page.getByText(/\d\.\d \/ 5/).first()).toBeVisible();
  await expect(page.getByRole("img", { name: /^Scores 1 to 5/ }).first()).toBeVisible();
  await expect(page.getByText("Comments (in random order)")).toBeVisible();

  await page.context().clearCookies();
  await login(page, /Log in as Professor/);
  await page.goto("/feedback");
  await expect(page.getByRole("heading", { name: "Course feedback" })).toBeVisible();
  await expect(page.getByText("After final grades").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /^Results for/ }).first()).toBeVisible(); // last trimester's course has final grades
});
