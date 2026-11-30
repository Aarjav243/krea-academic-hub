import { expect, test, type Page } from "@playwright/test";

// Studio records with the browser's MediaRecorder. Chrome 154's fake camera often answers "Requested device not found"
// after its first use, so the page gets a drawn canvas as its camera. The app's own recording and upload code still runs.
test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = Object.assign(document.createElement("canvas"), { width: 160, height: 120 });
      const g = c.getContext("2d")!;
      setInterval(() => { g.fillStyle = `hsl(${(Date.now() / 10) % 360} 60% 50%)`; g.fillRect(0, 0, 160, 120); }, 50);
      return c.captureStream(20);
    };
  });
});

async function login(page: Page, role: RegExp) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("button", { name: role }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
}

async function reset(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("Demo data is back to the start.")).toBeVisible({ timeout: 120_000 });
}

// Opens DATA202(A) and one item of its course menu.
async function openTab(page: Page, label: string, path: string) {
  await page.getByRole("button", { name: "Courses" }).click();
  await page.getByRole("link", { name: /^DATA202\(A\)/ }).click();
  await expect(page).toHaveURL(/\/courses\/\d+/, { timeout: 60_000 });
  await page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: label, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${path}$`), { timeout: 60_000 });
  await page.waitForLoadState("networkidle");
}

async function openAssignment3(page: Page, course: string) {
  await page.goto(`${course}/assignments`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("listitem").filter({ hasText: "Assignment 3" }).getByRole("link", { name: "Assignment 3" }).first().click();
  await expect(page.getByRole("heading", { name: "Assignment 3", level: 1 })).toBeVisible({ timeout: 60_000 });
  await page.waitForLoadState("networkidle");
}

async function record(page: Page, title: string) {
  await page.getByRole("button", { name: "Start recording" }).click();
  await expect(page.getByRole("button", { name: "Stop recording" })).toBeVisible();
  await page.waitForTimeout(2000);
  await page.getByRole("button", { name: "Stop recording" }).click();
  await page.getByRole("textbox", { name: "Recording title" }).fill(title);
  await page.getByRole("button", { name: "Save recording" }).click();
  await expect(page.getByRole("list", { name: "My recordings" })).toContainText(title, { timeout: 30_000 });
}

test("course tools 5b: live classes, Google Drive in a hand-in, and Studio videos in feedback", async ({ page }) => {
  test.setTimeout(420_000);
  await reset(page);

  // The professor makes the assignment, schedules and cancels live classes, and records a lecture
  await login(page, /Log in as Professor/);
  await page.getByRole("button", { name: "Courses" }).click();
  await page.getByRole("link", { name: /^DATA202\(A\)/ }).click();
  await page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: "Assignments" }).click();
  await expect(page).toHaveURL(/\/assignments$/);
  await page.getByRole("link", { name: "+ Assignment" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Assignment Name").fill("Assignment 3");
  await page.getByRole("button", { name: "Save & Publish" }).click();
  await expect(page.getByRole("heading", { name: "Assignment 3", level: 1 })).toBeVisible();

  await openTab(page, "BigBlueButton", "bigbluebutton");
  const course = page.url().replace(/\/bigbluebutton$/, "");
  await expect(page.getByRole("list", { name: "Past classes" })).toContainText("Week 3 live session");
  await expect(page.getByRole("list", { name: "Recordings" })).toContainText("Week 3 live session");
  await expect(page.getByRole("list", { name: "Coming up" })).toContainText("Revision session");
  const form = page.getByRole("form", { name: "Schedule a live class" });
  await form.getByRole("textbox", { name: "Class title" }).fill("Doubt clearing");
  await form.getByLabel("Date").first().fill("December 20, 2026");
  await form.getByLabel("Date").first().press("Tab");
  await form.getByRole("button", { name: "Schedule class" }).click();
  await expect(page.getByText("Class scheduled.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Coming up" })).toContainText("Doubt clearing");
  await page.getByRole("button", { name: "Cancel Revision session" }).click();
  await expect(page.getByRole("list", { name: "Coming up" })).not.toContainText("Revision session");

  await page.goto(`${course}/studio`);
  await page.waitForLoadState("networkidle");
  await record(page, "Lecture 1");
  await expect(page.getByText("Shared with the course", { exact: true })).toBeVisible();

  // The student joins the room, looks at Drive, hands in a Drive file, and records
  await login(page, /Log in as Student/);
  await openTab(page, "BigBlueButton", "bigbluebutton");
  await expect(page.getByRole("list", { name: "Coming up" })).toContainText("Doubt clearing");
  await page.getByRole("listitem").filter({ hasText: "Doubt clearing" }).getByRole("link", { name: "Join" }).click();
  await expect(page.getByRole("heading", { name: "Doubt clearing", level: 1 })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("region", { name: "Participants" })).toContainText("Moderator");
  await expect(page.getByRole("region", { name: "Participants" })).toContainText("You");
  await page.getByRole("link", { name: "Leave room" }).click();
  await expect(page.getByRole("heading", { name: "BigBlueButton", level: 1 })).toBeVisible({ timeout: 60_000 });

  await page.goto(`${course}/google-drive`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Demo, not real Google.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Shared with this course" })).toContainText("Course reading list");
  await expect(page.getByRole("list", { name: "My Drive" })).toContainText("My essay draft");

  await openAssignment3(page, course);
  await page.getByRole("button", { name: "Start Assignment" }).click();
  await page.getByRole("tab", { name: "Google Drive" }).click();
  await page.getByRole("combobox", { name: "Google Drive file" }).click();
  await page.getByRole("option", { name: /Course reading list/ }).click();
  await page.getByRole("button", { name: "Submit Assignment" }).click();
  await expect(page.getByText("Google Drive: Course reading list")).toBeVisible({ timeout: 30_000 });

  await page.goto(`${course}/studio`);
  await page.waitForLoadState("networkidle");
  await record(page, "My demo");
  await expect(page.getByText("Shared with the course", { exact: true })).toHaveCount(0); // a student's own recording stays private

  // The professor adds the Studio lecture to a comment on the student's work
  await login(page, /Log in as Professor/);
  await openAssignment3(page, course);
  await page.getByRole("link", { name: "SpeedGrader" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("combobox", { name: "Student" }).click();
  await page.getByRole("option", { name: /Meera Iyer/ }).click();
  await expect(page.getByText("Google Drive: Course reading list")).toBeVisible();
  await page.getByRole("textbox", { name: "Add a comment" }).fill("Watch this walk-through");
  await page.getByRole("combobox", { name: "Or add a Studio video" }).click();
  await page.getByRole("option", { name: "Lecture 1" }).click();
  await page.getByRole("button", { name: "Submit comment" }).click();
  await expect(page.getByText("Comment added.")).toBeVisible();

  // The student sees a video player in the Feedback box
  await login(page, /Log in as Student/);
  await openAssignment3(page, course);
  await expect(page.getByRole("complementary", { name: "Feedback" }).locator("video")).toBeVisible();
});
