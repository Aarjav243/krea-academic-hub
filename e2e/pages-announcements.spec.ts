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

// Opens DATA202(A) and then one item of its course menu. Returns the course address, for going back to the course home.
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

test("a front page becomes the course home; an unpublished page is hidden from students", async ({ page }) => {
  test.setTimeout(150_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  let course = await openTab(page, "Pages");

  // a front page
  await page.getByRole("link", { name: "+ Page" }).click();
  await page.getByLabel("Page Title").fill("Course guide");
  await page.getByLabel("Page content").fill("Everything you need to start.");
  await page.getByLabel("Use as Front Page").check({ force: true });
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Course guide", level: 1 })).toBeVisible({ timeout: 60_000 }); // the first visit compiles the page
  await expect(page).toHaveURL(/\/pages\/course-guide$/);

  // a page left unpublished
  await page.goto(`${course}/pages/new`);
  await page.getByLabel("Page Title").fill("Secret plans");
  await page.getByLabel("Page content").fill("Not for students yet.");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Secret plans", level: 1 })).toBeVisible();

  // choose it as the home page
  await page.goto(`${course}/pages`);
  await expect(page.getByRole("link", { name: "Secret plans" })).toBeVisible();
  await page.getByRole("button", { name: "Choose Home Page" }).click();
  await page.getByRole("combobox", { name: "Course home page" }).click();
  await page.getByRole("option", { name: "Pages Front Page" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await page.goto(course);
  await expect(page).toHaveURL(/\/pages\/front_page$/);
  await expect(page.getByText("Everything you need to start.")).toBeVisible();

  // the student lands on the front page, sees only the published page, and cannot open the hidden one
  await login(page, /Log in as Student/);
  course = await openTab(page, "Pages");
  await expect(page.getByRole("link", { name: "Course guide" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Secret plans" })).toHaveCount(0);
  const res = await page.goto(`${course}/pages/secret-plans`);
  expect(res?.status()).toBe(404);
  await page.goto(course);
  await expect(page).toHaveURL(/\/pages\/front_page$/);
});

test("a teacher posts an announcement; the student sees the unread dot, replies, and marks everything read", async ({ page }) => {
  test.setTimeout(150_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await openTab(page, "Announcements");
  await expect(page.getByRole("link", { name: /^Welcome to/ })).toBeVisible(); // from the seed
  await page.getByRole("link", { name: "+ Announcement" }).click();
  await page.getByLabel("Topic Title").fill("Quiz moved to Friday");
  await page.getByLabel("Announcement", { exact: true }).fill("The quiz is now on Friday.");
  await page.getByRole("button", { name: "Post" }).click();
  await expect(page.getByRole("link", { name: "Quiz moved to Friday" })).toBeVisible();

  // search finds it
  await page.getByLabel("Search announcements").fill("friday");
  await expect(page.getByRole("link", { name: "Quiz moved to Friday" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Welcome to/ })).toHaveCount(0);

  await login(page, /Log in as Student/);
  await openTab(page, "Announcements");
  const row = page.getByRole("listitem").filter({ hasText: "Quiz moved to Friday" });
  await expect(row.getByRole("img", { name: "Unread" })).toBeVisible();
  await row.getByRole("link", { name: "Quiz moved to Friday" }).click();
  await page.getByLabel("Reply", { exact: true }).fill("Thank you, noted.");
  await page.getByRole("button", { name: "Post Reply" }).click();
  await expect(page.getByRole("heading", { name: "1 reply" })).toBeVisible();

  await page.goBack();
  await page.getByRole("link", { name: "Announcements", exact: true }).first().click();
  await expect(page.getByRole("listitem").filter({ hasText: "Quiz moved to Friday" }).getByText("1 reply")).toBeVisible();
  await page.getByRole("button", { name: "Mark All as Read" }).click();
  await expect(page.getByRole("img", { name: "Unread" })).toHaveCount(0);
});

test("a teacher edits the syllabus; the student sees the text, the Course Summary and Jump to Today", async ({ page }) => {
  test.setTimeout(150_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await openTab(page, "Syllabus");
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Syllabus content").fill("Read the guide twice. Ask early.");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Read the guide twice. Ask early.")).toBeVisible();

  await login(page, /Log in as Student/);
  await openTab(page, "Syllabus");
  await expect(page.getByText("Read the guide twice. Ask early.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await expect(page.getByRole("table", { name: "Course Summary" })).toBeVisible();
  await page.getByRole("button", { name: "Jump to Today" }).click();
  await expect(page.getByLabel(/\(today\)/)).toBeVisible(); // the mini calendar marks today
});
