import { expect, test, type Page } from "@playwright/test";

// The demo story from prd.md section 12, steps 1 to 7 (step 8, "every screen opens", is task 7.2).
// It runs twice, each time after a reset, so a green run proves the reset puts the story back.

async function login(page: Page, role: RegExp) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("button", { name: role }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
}

async function reset(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("Demo data is back to the start.")).toBeVisible({ timeout: 30_000 });
}

async function openCourseTab(page: Page, tab: string) {
  await page.getByRole("button", { name: "Courses" }).click();
  await page.getByRole("link", { name: /^DATA202\(A\)/ }).click();
  await page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: tab }).click();
  await expect(page).toHaveURL(new RegExp(`/${tab.toLowerCase()}$`)); // wait for the page change
}

// the % on Meera's DATA202 card in the Attendance section
async function sectionPct(page: Page) {
  await page.goto("/attendance");
  const card = page.getByRole("region", { name: /^DATA202/ });
  await expect(card).toContainText("%");
  return { pct: Number((await card.innerText()).match(/(\d+(?:\.\d+)?)%/)![1]), text: await card.innerText() };
}

async function trackerDone(page: Page) {
  await page.goto("/grades-credits/tracker");
  const text = await page.getByRole("region", { name: "Total credits" }).innerText();
  return Number(text.match(/(\d+) done/)![1]);
}

async function totalLine(page: Page) {
  await page.goto("/grades-credits");
  return page.getByText(/^Total Credits : \d+ \| CGPA : \d+\.\d\d$/).innerText();
}

async function story(page: Page) {
  await reset(page);

  // 1. professor: Assignment 3 (10 points is the default, file upload, due in 3 days), then fixes one biometric Absent
  await login(page, /Log in as Professor/);
  await openCourseTab(page, "Assignments");
  await page.waitForLoadState("networkidle"); // a click before the page is ready does nothing
  await page.getByRole("link", { name: "+ Assignment" }).click();
  await expect(page).toHaveURL(/assignments\/new/);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Assignment Name").fill("Assignment 3");
  await page.getByRole("button", { name: "Manage Assign To" }).click();
  const tray = page.getByRole("dialog", { name: "Manage Assign To" });
  await tray.getByLabel("Date").first().fill("August 29, 2026");
  await tray.getByLabel("Date").first().press("Tab");
  await tray.getByRole("button", { name: "Apply" }).click();
  await page.getByRole("button", { name: "Save & Publish" }).click();
  await expect(page.getByRole("heading", { name: "Assignment 3", level: 1 })).toBeVisible();
  await expect(page.getByText("Due 29 Aug 2026")).toBeVisible();

  await openCourseTab(page, "Attendance");
  await page.getByRole("button", { name: "Status" }).click(); // Absent first
  const row = page.getByRole("row").filter({ has: page.getByRole("button", { name: "Mark Present" }) }).first();
  const fixed = (await row.getByRole("cell").first().innerText()).split("\n")[0];
  expect(fixed).not.toContain("Meera"); // her one absence stays, for the leave in step 2
  await row.getByRole("button", { name: "Mark Present" }).click();
  await page.getByLabel("Reason").fill("Biometric failed");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(`${fixed} marked Present.`)).toBeVisible();

  // 2. student: sees the assignment, the same % in both places, hands in a file, asks for leave
  await login(page, /Log in as Student/);
  await expect(page.getByRole("region", { name: "Course work" })).toContainText("Assignment 3");
  const before = await sectionPct(page);
  expect(before.text).toContain("1 absent");
  await openCourseTab(page, "Attendance");
  await expect(page.getByRole("heading", { name: `${before.pct}% attendance` })).toBeVisible();
  const doneBefore = await trackerDone(page);
  const totalBefore = await totalLine(page);

  await openCourseTab(page, "Assignments");
  await page.getByRole("listitem").filter({ hasText: "Assignment 3" }).getByRole("link", { name: "Assignment 3" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Start Assignment" }).click();
  await page.locator("input[type=file]").setInputFiles({ name: "answers.txt", mimeType: "text/plain", buffer: Buffer.from("my answers") });
  await page.getByRole("button", { name: "Submit Assignment" }).click();
  await expect(page.getByTestId("confetti")).toBeVisible();
  await expect(page.getByRole("button", { name: "New Attempt" })).toBeVisible();

  await page.goto("/leave");
  await page.waitForLoadState("networkidle"); // a click before the page is ready does nothing
  const missed = page.getByRole("row").filter({ hasText: "DATA202" }).filter({ has: page.getByRole("link", { name: "Apply for leave" }) }).first();
  await missed.getByRole("link", { name: "Apply for leave" }).click();
  await expect(page).toHaveURL(/from=/); // the form is rebuilt for the new date; typing before that is lost
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Reason").fill("Fever, doctor's note kept");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Your leave request was sent.")).toBeVisible();

  // 3. professor: To-Do, SpeedGrader 9/10 with a comment, approves the leave
  await login(page, /Log in as Professor/);
  await page.getByRole("region", { name: "Needs grading" }).getByRole("link", { name: "Assignment 3" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("combobox", { name: "Student" }).click();
  await page.getByRole("option", { name: /Meera Iyer/ }).click();
  await expect(page.getByRole("heading", { name: "Meera Iyer", level: 2 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("textbox", { name: "Score" }).fill("9");
  await page.getByRole("button", { name: "Save grade" }).click();
  await expect(page.getByText("Graded 9 / 10")).toBeVisible();
  await page.getByRole("textbox", { name: "Add a comment" }).fill("Well done");
  await page.getByRole("button", { name: "Submit comment" }).click();
  await expect(page.getByText("Well done")).toBeVisible();

  await page.goto("/admin/leave");
  const queued = page.getByRole("row").filter({ hasText: "Meera Iyer" }).filter({ hasText: "Fever" });
  await queued.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Request approved.")).toBeVisible();

  // 4. admin approves the same leave
  await login(page, /Log in as Admin/);
  await page.goto("/admin/leave");
  await page.getByRole("row").filter({ hasText: "Meera Iyer" }).filter({ hasText: "Fever" }).getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Request approved.")).toBeVisible();

  // 3 and 4, seen by the student: the grade, and the % went up (Absent turned into Leave)
  await login(page, /Log in as Student/);
  await openCourseTab(page, "Assignments");
  await page.getByRole("listitem").filter({ hasText: "Assignment 3" }).getByRole("link", { name: "Assignment 3" }).click();
  const feedback = page.getByRole("complementary", { name: "Feedback" });
  await expect(feedback).toContainText("9 / 10");
  await expect(feedback).toContainText("Well done");
  const after = await sectionPct(page);
  expect(after.pct).toBeGreaterThan(before.pct);
  expect(after.text).toContain("0 absent");
  await openCourseTab(page, "Attendance");
  await expect(page.getByRole("heading", { name: `${after.pct}% attendance` })).toBeVisible();

  // 5. admin: the below-75% report, and the change log shows the professor's fix
  await login(page, /Log in as Admin/);
  await page.getByRole("link", { name: "Admin", exact: true }).click();
  await page.getByRole("link", { name: "Reports", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Students below 75%" })).toBeVisible();
  await page.getByRole("link", { name: "Change log" }).click();
  const line = page.getByRole("row").filter({ hasText: fixed }).filter({ hasText: "Biometric failed" }).first();
  await expect(line).toContainText("Dr. Arjun Menon");
  await expect(line).toContainText("Absent → Present");

  // 6. professor: final grade A, Excellent. The student sees the grade, new GPA numbers and +4 credits done
  await login(page, /Log in as Professor/);
  await page.goto("/courses/1351/final-grades");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Letter grade for Meera Iyer").selectOption("A");
  await page.getByLabel("Trajectory for Meera Iyer").selectOption("EXCELLENT");
  await page.getByRole("button", { name: /Submit final grades/ }).click();
  await expect(page.getByText("Final grades submitted for 1 student.")).toBeVisible();

  await login(page, /Log in as Student/);
  await page.goto("/grades-credits");
  const graded = page.getByRole("row").filter({ hasText: "DATA202" });
  await expect(graded).toContainText("A");
  await expect(graded).toContainText("Excellent");
  expect(await totalLine(page)).not.toBe(totalBefore); // credits and CGPA moved
  expect(await trackerDone(page)).toBe(doneBefore + 4);

  // 7. HOD: own discipline only
  await login(page, /Log in as HOD/);
  await page.goto("/admin/reports");
  await expect(page.getByRole("heading", { name: "Students below 75%" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^ECON/ })).toHaveCount(0);
  await page.goto("/admin/reports?discipline=ECON");
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
}

for (const run of ["first", "second"]) {
  test(`demo story, steps 1 to 7, ${run} run after a reset`, async ({ page }) => {
    test.setTimeout(360_000); // a reset, about 12 logins and first-time page compiles
    await story(page);
  });
}
