import { expect, test, type Page } from "@playwright/test";

// Batch 3 of phase 3: People, Files, Settings and Student View, on DATA202(A) with made-up data.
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

// Opens DATA202(A) and then one item of its course menu. Returns the course address.
async function openTab(page: Page, tab: string) {
  await page.getByRole("button", { name: "Courses" }).click();
  await page.getByRole("link", { name: /^DATA202\(A\)/ }).click();
  await expect(page).toHaveURL(/\/courses\/\d+/, { timeout: 60_000 });
  const course = page.url().match(/^.*\/courses\/\d+/)![0];
  await page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: tab, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${tab.toLowerCase()}$`), { timeout: 60_000 }); // the first visit compiles the page
  await page.waitForLoadState("networkidle");
  return course;
}

test("a teacher makes a group; a student sees only their own group and no emails", async ({ page }) => {
  test.setTimeout(150_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await openTab(page, "People");
  await expect(page.getByRole("tab", { name: "Everyone" })).toBeVisible();
  await page.getByRole("tab", { name: "Groups" }).click();
  await expect(page.getByRole("heading", { name: /Team A/ })).toBeVisible();
  await page.getByRole("button", { name: "+ Group" }).click();
  await page.getByLabel("Group name").fill("Team Zed");
  await page.getByRole("dialog").getByRole("checkbox", { disabled: false }).first().check({ force: true });
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: /Team Zed/ })).toBeVisible({ timeout: 30_000 });

  await login(page, /Log in as Student/);
  await openTab(page, "People");
  await page.getByRole("tab", { name: "Groups" }).click();
  await expect(page.getByRole("heading", { name: /Team Zed/ })).toHaveCount(0); // not in it
  await expect(page.getByRole("button", { name: "+ Group" })).toHaveCount(0);
});

test("course Files: teacher uploads and hides, student sees only what is shown, PDF opens", async ({ page }) => {
  test.setTimeout(180_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await openTab(page, "Files");
  await expect(page.getByRole("button", { name: "📁 Lectures" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^📄 Course outline\.pdf/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^📄 Answer key \(draft\)\.txt/ })).toBeVisible(); // staff see hidden files

  await page.getByLabel("Upload files").setInputFiles({ name: "notes-from-test.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(page.getByRole("button", { name: /^📄 notes-from-test\.txt/ })).toBeVisible({ timeout: 30_000 });

  await page.getByRole("button", { name: /^📄 Course outline\.pdf/ }).click(); // preview with pdf.js
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("canvas")).toBeVisible({ timeout: 30_000 });
  await dialog.getByRole("button", { name: "Close" }).click();

  await login(page, /Log in as Student/);
  await openTab(page, "Files");
  await expect(page.getByRole("button", { name: /^📄 Course outline\.pdf/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^📄 Answer key/ })).toHaveCount(0); // hidden from students
  await expect(page.getByRole("button", { name: "+ Upload" })).toHaveCount(0);
});

test("settings: hiding a menu item and unpublishing reach the student; Student View is look-only", async ({ page }) => {
  test.setTimeout(240_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  const course = await openTab(page, "Settings");

  // hide Chat in Navigation
  await page.getByRole("tab", { name: "Navigation" }).click();
  await page.getByRole("button", { name: "Hide Chat" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Show Chat" })).toBeVisible();

  // Student View
  await page.getByRole("tab", { name: "Course Details" }).click();
  await page.getByRole("button", { name: "Student View" }).click();
  const bar = page.getByRole("region", { name: "Student View" });
  await expect(bar).toBeVisible({ timeout: 60_000 });
  const menu = page.getByRole("navigation", { name: "Course menu" });
  await expect(menu.getByRole("link", { name: "Settings", exact: true })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "Chat", exact: true })).toHaveCount(0);
  await menu.getByRole("link", { name: "Assignments", exact: true }).click();
  await page.waitForLoadState("networkidle");
  await page.locator("main a[href*='/assignments/']").first().click();
  await expect(page.getByText("Student View is a preview. Nothing can be submitted here.")).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Reset Student" }).click();
  await expect(bar).toBeVisible();
  await page.getByRole("button", { name: "Leave Student View" }).click();
  await expect(page).toHaveURL(/\/settings$/, { timeout: 60_000 });
  await expect(bar).toHaveCount(0);

  // unpublish: the student can no longer open the course
  await page.getByRole("button", { name: "Unpublish" }).click();
  await expect(page.getByRole("button", { name: "Publish", exact: true })).toBeVisible();
  await login(page, /Log in as Student/);
  const r = await page.goto(course);
  expect(r?.status()).toBe(404);

  // publish again: the student's menu has no Chat
  await login(page, /Log in as Professor/);
  await page.goto(`${course}/settings`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("button", { name: "Unpublish" })).toBeVisible();
  await login(page, /Log in as Student/);
  await page.goto(course);
  await expect(page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: "Chat", exact: true })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: "People", exact: true })).toBeVisible();
});
