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

async function openAssignments(page: Page) {
  await page.getByRole("button", { name: "Courses" }).click();
  await page.getByRole("link", { name: /^DATA202\(A\)/ }).click();
  await page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: "Assignments" }).click();
  await expect(page).toHaveURL(/\/assignments$/); // the course home also lists assignments in its sidebar, so wait for the page change
}

test("the professor grades a hand-in, regrades with a reason, comments with a file; the student sees all of it", async ({ page }) => {
  test.setTimeout(150_000); // a reset, four logins and first-time page compiles
  await reset(page);

  // the professor publishes an assignment (no dates, so it is open now)
  await login(page, /Log in as Professor/);
  await openAssignments(page);
  await page.getByRole("link", { name: "+ Assignment" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Assignment Name").fill("Assignment 3");
  await page.getByRole("button", { name: "Save & Publish" }).click();
  await expect(page.getByRole("heading", { name: "Assignment 3", level: 1 })).toBeVisible();

  // the student hands in a file
  await page.context().clearCookies();
  await login(page, /Log in as Student/);
  await openAssignments(page);
  await page.getByRole("listitem").filter({ hasText: "Assignment 3" }).getByRole("link", { name: "Assignment 3" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Start Assignment" }).click();
  await page.locator("input[type=file]").setInputFiles({ name: "answers.txt", mimeType: "text/plain", buffer: Buffer.from("my answers") });
  await page.getByRole("button", { name: "Submit Assignment" }).click();
  await expect(page.getByTestId("confetti")).toBeVisible();

  // the professor opens SpeedGrader for that student
  await page.context().clearCookies();
  await login(page, /Log in as Professor/);
  await openAssignments(page);
  await page.getByRole("link", { name: "Assignment 3" }).click();
  await page.getByRole("link", { name: "SpeedGrader" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("combobox", { name: "Student" }).click();
  await page.getByRole("option", { name: /Meera Iyer/ }).click();
  await expect(page.getByRole("heading", { name: "Meera Iyer", level: 2 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Download" })).toBeVisible();
  await expect(page.getByTitle("Preview of answers.txt")).toBeVisible();
  await page.waitForLoadState("networkidle");

  // first grade
  const score = page.getByRole("textbox", { name: "Score" });
  await score.fill("8");
  await page.getByRole("button", { name: "Save grade" }).click();
  await expect(page.getByText("Grade saved.")).toBeVisible();
  await expect(page.getByText("Graded 8 / 10")).toBeVisible();

  // a new score needs a reason, and the old one stays in the history
  await score.fill("9");
  await page.getByRole("button", { name: "Save grade" }).click();
  await expect(page.getByText("Give a reason for changing a score that was already given.")).toBeVisible();
  await page.getByRole("textbox", { name: "Reason for the change" }).fill("Second answer was right");
  await page.getByRole("button", { name: "Save grade" }).click();
  await expect(page.getByText("8 → 9 / 10")).toBeVisible();
  await expect(page.getByText("Reason: Second answer was right")).toBeVisible();
  await expect(page.getByText("Graded 8 / 10")).toBeVisible();

  // a comment with an emoji and a file
  await page.getByRole("textbox", { name: "Add a comment" }).fill("Well done");
  await page.getByRole("button", { name: "Add thumbs up emoji" }).click();
  await page.getByLabel("Attach a file to the comment").setInputFiles({ name: "feedback.txt", mimeType: "text/plain", buffer: Buffer.from("see the notes") });
  await page.getByRole("button", { name: "Submit comment" }).click();
  await expect(page.getByText("Well done👍")).toBeVisible();

  // the student sees the score, the comment and the file, and can open the file
  await page.context().clearCookies();
  await login(page, /Log in as Student/);
  await openAssignments(page);
  await page.getByRole("listitem").filter({ hasText: "Assignment 3" }).getByRole("link", { name: "Assignment 3" }).click();
  const feedback = page.getByRole("complementary", { name: "Feedback" });
  await expect(feedback).toContainText("9 / 10");
  await expect(feedback).toContainText("Well done👍");
  const href = await feedback.getByRole("link", { name: "feedback.txt" }).getAttribute("href");
  expect((await page.request.get(href!)).status()).toBe(200);
});

test("with anonymous grading on, no student name reaches the grader's page", async ({ page }) => {
  test.setTimeout(90_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await openAssignments(page);
  await page.getByRole("link", { name: "+ Assignment" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Assignment Name").fill("Blind test");
  await page.getByText("Graders cannot see students' names").click();
  await page.getByRole("button", { name: "Save & Publish" }).click();
  await expect(page.getByRole("heading", { name: "Blind test", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "SpeedGrader" }).click();
  await expect(page.getByRole("heading", { name: /^Student \d+$/, level: 2 })).toBeVisible();
  await page.reload(); // the first page load was /login, whose demo account list stays in the page source
  expect(await page.content()).not.toContain("Meera Iyer");
  await expect(page.getByText("Hide student names")).toHaveCount(0);
});

test("a student cannot open SpeedGrader", async ({ page }) => {
  await login(page, /Log in as Student/);
  await page.goto("/courses/1/gradebook/speed_grader?assignment=1");
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
});
