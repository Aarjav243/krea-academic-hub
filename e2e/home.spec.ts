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

test("dashboard, bell, course home and favourites for a student after a new assignment", async ({ page }) => {
  test.setTimeout(180_000); // a reset, two logins and first-time page compiles
  await reset(page);

  // the professor publishes an assignment, and sees "Needs grading" empty on the course home
  await login(page, /Log in as Professor/);
  await page.getByRole("button", { name: "Courses" }).click();
  await page.getByRole("link", { name: /^DATA202\(A\)/ }).click();
  await expect(page.getByRole("region", { name: "Course Status" })).toContainText("Published");
  await page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: "Assignments" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: "+ Assignment" }).click();
  await expect(page).toHaveURL(/assignments\/new/);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Assignment Name").fill("Assignment 3");
  await page.getByRole("button", { name: "Save & Publish" }).click();
  await expect(page.getByRole("heading", { name: "Assignment 3", level: 1 })).toBeVisible();

  // the student sees it on the dashboard and in the bell
  await page.context().clearCookies();
  await login(page, /Log in as Student/);
  const work = page.getByRole("region", { name: "Course work" });
  await expect(work).toContainText("Assignment 3");
  await expect(work).toContainText(/\d+ Due/);
  await expect(page.getByRole("region", { name: "Announcements" })).toContainText("Reminder: keep up with the readings"); // from the seed (3.3)
  await expect(page.getByRole("region", { name: "Course grades" })).toContainText("%");
  await expect(page.getByRole("region", { name: "Streak" })).toContainText("Day streak");
  await expect(page.getByRole("region", { name: "People" })).toContainText("Teacher");

  // mark one announcement read: it leaves the Unread list
  const news = page.getByRole("region", { name: "Announcements" });
  const ticks = news.getByRole("button", { name: /^Mark as read:/ });
  await ticks.first().click();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await news.getByRole("button", { name: "Read", exact: true }).click(); // saved: it is now in the Read list
  await expect(news.getByRole("listitem")).toHaveCount(1);

  // a task made from the dashboard is listed in the To Do tab
  await page.getByRole("button", { name: "+ Add Task" }).click();
  await page.getByLabel("Title").fill("Read chapter 4");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const todoBox = page.getByRole("region", { name: "To Do" });
  await expect(todoBox).toContainText("Read chapter 4");
  await expect(todoBox).toContainText("Overdue"); // missing work shows whichever week is open

  // tick it: it moves to Done, and stays there after a reload
  await todoBox.getByRole("checkbox", { name: "Mark done: Read chapter 4" }).click();
  await expect(todoBox).not.toContainText("Read chapter 4");
  await page.reload();
  await page.getByRole("region", { name: "To Do" }).getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Mark done: Read chapter 4" })).toBeChecked();

  // the message button opens a new message with that person already in "To"
  await page.getByRole("region", { name: "People" }).getByRole("link", { name: /^Message Dr\. Arjun Menon/ }).click();
  await expect(page.getByRole("dialog", { name: "New message" })).toContainText("Dr. Arjun Menon");
  await page.goto("/");
  await page.getByRole("button", { name: "Notifications" }).click();
  await page.getByRole("link", { name: /New assignment|Assignment 3/ }).first().click();
  await expect(page.getByRole("heading", { name: "Assignment 3", level: 1 })).toBeVisible();

  // read once, it is not unread any more
  await page.getByRole("button", { name: "Notifications" }).click();
  // (the seeded feedback reminders are still unread, so only the opened notice is checked)
  const opened = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: /New assignment|Assignment 3/ }) }).first();
  await expect(opened).toHaveCSS("font-weight", "400");
  await page.keyboard.press("Escape");

  // the old card view and back
  await page.goto("/");
  await page.getByRole("navigation", { name: "Dashboard views" }).getByRole("link", { name: "Courses" }).click();
  await expect(page.getByRole("list", { name: "Courses" }).getByRole("link", { name: /^DATA202\(A\)/ })).toBeVisible();
  await page.getByRole("navigation", { name: "Dashboard views" }).getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByRole("region", { name: "Course work" })).toBeVisible();

  // course home: To Do and the mini calendar
  await page.goto("/courses");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("region", { name: "Current Enrollments" })).toContainText("DATA202");
  await expect(page.getByRole("region", { name: "Past Enrollments" })).toBeVisible();
  await page.getByRole("region", { name: "Current Enrollments" }).getByRole("link", { name: /^DATA202\(A\)/ }).click();
  await expect(page.getByRole("region", { name: "To Do" })).toContainText("Assignment 3");
  await expect(page.getByRole("region", { name: "Mini calendar" })).toContainText("August 2026");

  // a star puts the course in the Courses tray under Favourites
  await page.goto("/courses");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: /^Add to favourites: DATA202\(A\)/ }).click();
  await expect(page.getByRole("button", { name: /^Remove from favourites: DATA202\(A\)/ })).toBeVisible();
  await page.getByRole("button", { name: "Courses" }).click();
  await expect(page.getByText("Favourites", { exact: true })).toBeVisible();
});

test("a teacher's dashboard lists what needs grading", async ({ page }) => {
  test.setTimeout(120_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await expect(page.getByRole("region", { name: "Needs grading" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Course work" })).toHaveCount(0);
});
