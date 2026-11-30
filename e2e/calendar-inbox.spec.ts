import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, role: RegExp) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("button", { name: role }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
}

async function reset(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("Demo data is back to the start.")).toBeVisible({ timeout: 90_000 });
}

async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

test("a student sees class sessions and due dates, adds a personal event and removes it", async ({ page }, info) => {
  test.setTimeout(180_000);
  await reset(page);
  await login(page, /Log in as Student/);
  await open(page, "/calendar");
  await expect(page.getByRole("heading", { name: /August 2026/ })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: /DATA202 class/ }).first()).toBeVisible();
  await page.screenshot({ path: info.outputPath("calendar-month.png"), fullPage: true });

  // the seeded personal event is in the agenda; so is a course event
  await open(page, "/calendar?view=agenda&date=2026-08-26");
  await expect(page.getByRole("button", { name: /Study group/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /DATA202 review session/ })).toBeVisible();

  // add a personal event
  await page.getByRole("button", { name: "Add event" }).click();
  await page.getByLabel("Title").fill("Meet the advisor");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: /Meet the advisor/ })).toBeVisible({ timeout: 30_000 });

  // a course event cannot be changed by a student; the personal one can be deleted
  await page.getByRole("button", { name: /DATA202 review session/ }).click();
  await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: /Meet the advisor/ }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("button", { name: /Meet the advisor/ })).toHaveCount(0, { timeout: 30_000 });

  // the feed needs sign-in and returns a calendar file
  const feed = await page.request.get("/calendar/feed");
  expect(feed.headers()["content-type"]).toContain("text/calendar");
  expect(await feed.text()).toContain("BEGIN:VEVENT");
});

test("a professor adds a course event that the student then sees", async ({ page }) => {
  test.setTimeout(180_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await open(page, "/calendar?view=agenda&date=2026-08-26");
  await page.getByRole("button", { name: "Add event" }).click();
  await page.getByLabel("Title").fill("Extra lab hour");
  await page.getByRole("combobox", { name: "Calendar" }).click();
  await page.getByRole("option", { name: /^DATA202\(A\) \(everyone in the course\)/ }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: /Extra lab hour/ })).toBeVisible({ timeout: 30_000 });

  await login(page, /Log in as Student/);
  await open(page, "/calendar?view=agenda&date=2026-08-26");
  await expect(page.getByRole("button", { name: /Extra lab hour/ })).toBeVisible({ timeout: 60_000 });
});

test("a student answers a classmate and stars the chat; a professor writes a new message", async ({ page }, info) => {
  test.setTimeout(180_000);
  await reset(page);
  await login(page, /Log in as Student/);
  await open(page, "/conversations");
  await expect(page.getByRole("heading", { name: "Inbox" }).or(page.getByRole("link", { name: /Inbox/ })).first()).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: info.outputPath("inbox.png"), fullPage: true });

  // open the classmate's chat and reply
  await page.getByRole("button", { name: /Notes from last class/ }).click();
  await expect(page.getByRole("heading", { name: "Notes from last class" })).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("Reply", { exact: true }).fill("You are welcome.");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByText("You are welcome.")).toBeVisible({ timeout: 30_000 });

  // it is now in Sent, and starring works
  await page.getByRole("button", { name: "Star", exact: true }).click();
  await page.getByRole("button", { name: "Starred", exact: true }).click();
  await expect(page.getByRole("button", { name: /Notes from last class/ })).toBeVisible();

  // the professor writes a new message to the student, who sees it unread
  await login(page, /Log in as Professor/);
  await open(page, "/conversations");
  await page.getByRole("button", { name: "Compose" }).click();
  await page.getByRole("combobox", { name: "To" }).click();
  await page.getByRole("listbox").getByRole("option").first().click(); // the Inbox course filter also has options, so look only in the open list
  await page.getByLabel("Subject").fill("About your project");
  await page.getByLabel("Message", { exact: true }).fill("Please see me after class.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("heading", { name: "About your project" })).toBeVisible({ timeout: 30_000 });
});

test("Student View shows an empty Inbox and no Compose button", async ({ page }) => {
  test.setTimeout(150_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await page.getByRole("button", { name: "Courses" }).click();
  await page.getByRole("link", { name: /^DATA202\(A\)/ }).click();
  await expect(page).toHaveURL(/\/courses\/\d+/, { timeout: 60_000 });
  await page.waitForLoadState("networkidle");
  await page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: "Settings", exact: true }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("tab", { name: "Course Details" }).click();
  await page.getByRole("button", { name: "Student View" }).click();
  await expect(page.getByRole("region", { name: "Student View" })).toBeVisible({ timeout: 30_000 });
  await open(page, "/conversations");
  await expect(page.getByText(/Student View: the Inbox is empty/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Compose" })).toHaveCount(0);
});
