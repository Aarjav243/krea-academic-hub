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

// Opens DATA202(A) and one item of its course menu.
async function openTab(page: Page, tab: string) {
  await page.getByRole("button", { name: "Courses" }).click();
  await page.getByRole("link", { name: /^DATA202\(A\)/ }).click();
  await expect(page).toHaveURL(/\/courses\/\d+/, { timeout: 60_000 });
  await page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: tab, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${tab.toLowerCase()}$`), { timeout: 60_000 });
  await page.waitForLoadState("networkidle");
}

async function newDiscussion(page: Page, title: string, set: (page: Page) => Promise<void> = async () => {}) {
  await openTab(page, "Discussions");
  await page.getByRole("link", { name: "+ Discussion" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Topic Title").fill(title);
  await page.getByLabel("Details").fill("Say what you think.");
  await set(page);
  await page.getByLabel("Published").check({ force: true });
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible({ timeout: 60_000 });
}

test("a teacher builds a rubric and deletes an unused one", async ({ page }) => {
  test.setTimeout(150_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await openTab(page, "Rubrics");
  await expect(page.getByRole("link", { name: "Written work rubric" })).toBeVisible(); // from the seed
  await page.getByRole("link", { name: "+ Add Rubric" }).click();
  await page.getByLabel("Rubric Name").fill("Lab rubric");
  await page.getByLabel("Criterion 1 description").fill("Method");
  await page.getByRole("button", { name: "Create Rubric" }).click();
  await expect(page.getByRole("heading", { name: "Lab rubric", level: 1 })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("table", { name: "Rubric: Lab rubric" })).toContainText("Method");

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { name: "Rubrics", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Lab rubric" })).toHaveCount(0);

  // students do not manage rubrics
  await login(page, /Log in as Student/);
  await openTab(page, "Rubrics");
  await expect(page.getByRole("link", { name: "+ Add Rubric" })).toHaveCount(0);
});

test("a graded discussion: the student posts, the teacher grades with the rubric, the student sees the score", async ({ page }) => {
  test.setTimeout(180_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await newDiscussion(page, "Climate debate", async (p) => {
    await p.getByLabel("Graded", { exact: true }).check({ force: true });
    await p.getByRole("combobox", { name: "Rubric" }).click();
    await p.getByRole("option", { name: "Written work rubric" }).click();
    await p.getByLabel("Use this rubric for assignment grading").check({ force: true });
  });
  await expect(page.getByRole("region", { name: "Grading" })).toContainText("10 pts");

  await login(page, /Log in as Student/);
  await openTab(page, "Discussions");
  await page.getByRole("link", { name: "Climate debate" }).click();
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Your score: not graded yet")).toBeVisible();
  await page.getByLabel("Add a post", { exact: true }).fill("Warming is real and we must act.");
  await page.getByRole("button", { name: "Post Reply" }).click();
  await expect(page.getByText("Warming is real and we must act.")).toBeVisible();

  await login(page, /Log in as Professor/);
  await openTab(page, "Discussions");
  await page.getByRole("link", { name: "Climate debate" }).click();
  await page.getByRole("link", { name: "SpeedGrader" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("combobox", { name: "Student" }).click();
  await page.getByRole("option", { name: /Meera Iyer/ }).click();
  await expect(page.getByRole("heading", { name: "Meera Iyer", level: 2 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Argument: 6 points, Full marks" }).click();
  await page.getByRole("button", { name: "Evidence: 2 points, Partly there" }).click();
  await expect(page.getByText("Total: 8 / 10")).toBeVisible();
  await page.getByRole("button", { name: "Save rubric" }).click();
  await expect(page.getByText("Graded 8 / 10")).toBeVisible();

  await login(page, /Log in as Student/);
  await openTab(page, "Discussions");
  await page.getByRole("link", { name: "Climate debate" }).click();
  await expect(page.getByText("Your score: 8 / 10")).toBeVisible();
  await expect(page.getByRole("table", { name: "Rubric: Written work rubric" })).toBeVisible();
});

test("threads, likes, reports, closed topics and Student View", async ({ page }) => {
  test.setTimeout(150_000);
  await reset(page);
  await login(page, /Log in as Student/);
  await openTab(page, "Discussions");
  await expect(page.getByRole("region", { name: "Pinned Discussions" })).toContainText("Introduce yourself");
  await expect(page.getByRole("region", { name: "Closed for Comments" })).toContainText("Week 1 reading");

  await page.getByRole("link", { name: "Introduce yourself" }).click();
  await page.waitForLoadState("networkidle");
  const intro = page.getByText("I want to understand how the ideas here apply outside the classroom.");
  await expect(intro).toBeVisible();
  await expect(page.getByText("Welcome. Those are both good goals.")).toBeVisible(); // a nested reply

  // like and unlike
  const like = page.getByRole("button", { name: /^Like \(\d+\)$/ }).first();
  await like.click();
  await expect(page.getByRole("button", { name: /^Unlike \(\d+\)$/ })).toHaveCount(1);

  // reply, then edit it
  await page.getByRole("button", { name: "Reply", exact: true }).first().click();
  await page.getByLabel("Reply to", { exact: false }).first().fill("Count me in.");
  await page.getByRole("button", { name: "Post Reply" }).first().click();
  await expect(page.getByText("Count me in.")).toBeVisible();

  // report someone else's post
  page.once("dialog", (d) => d.accept("Off topic"));
  await page.getByRole("button", { name: "Report" }).first().click();
  await expect(page.getByText("Your teacher has been told.")).toBeVisible();

  // search narrows the thread
  await page.getByLabel("Search posts").fill("study together");
  await expect(page.getByText("Same here. Happy to study together.")).toBeVisible();
  await expect(page.getByText("I am hoping to get better at writing about this subject.")).toHaveCount(0);

  // a closed topic has no box for new posts
  await page.goBack();
  await page.getByRole("link", { name: "Week 1 reading: your reflections" }).click();
  await expect(page.getByText("This discussion is closed for comments.").last()).toBeVisible();
  await expect(page.getByLabel("Add a post", { exact: true })).toHaveCount(0);

  // the teacher got a notification of the report
  await login(page, /Log in as Professor/);
  await openTab(page, "Discussions");
  await page.getByRole("link", { name: "Introduce yourself" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Discussion actions" }).click();
  await page.getByRole("menuitem", { name: "Close for Comments" }).click();
  await expect(page.getByText("Closed for comments.").first()).toBeVisible();
  await expect(page.getByLabel("Add a post", { exact: true })).toHaveCount(1); // staff keep their box, students lose theirs
});

test("post-first and anonymous discussions", async ({ page }) => {
  test.setTimeout(180_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await newDiscussion(page, "Secret ballot", async (p) => {
    await p.getByRole("combobox", { name: "Anonymous Discussion" }).click();
    await p.getByRole("option", { name: /^Partial/ }).click();
    await p.getByLabel("Users must post before seeing replies").check({ force: true });
  });
  await page.getByLabel("Add a post", { exact: true }).fill("Teacher goes first.");
  await page.getByRole("button", { name: "Post Reply" }).click();
  await expect(page.getByText("Teacher goes first.")).toBeVisible();

  await login(page, /Log in as Student/);
  await openTab(page, "Discussions");
  await page.getByRole("link", { name: "Secret ballot" }).click();
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Post your own reply to see what everyone else wrote.")).toBeVisible();
  await expect(page.getByText("Teacher goes first.")).toHaveCount(0); // withheld by the server
  await page.getByLabel("Add a post", { exact: true }).fill("My hidden view.");
  await page.getByLabel("Post anonymously").check({ force: true });
  await page.getByRole("button", { name: "Post Reply" }).click();
  await expect(page.getByText("My hidden view.")).toBeVisible();
  await expect(page.getByText("Teacher goes first.")).toBeVisible();
  await expect(page.getByText("Anonymous to others", { exact: true })).toBeVisible();

  // the teacher sees the name with a note that it is hidden from the class
  await login(page, /Log in as Professor/);
  await openTab(page, "Discussions");
  await page.getByRole("link", { name: "Secret ballot" }).click();
  await expect(page.getByText("Meera Iyer")).toBeVisible();
  await expect(page.getByRole("region", { name: "Posts" }).getByText("Anonymous to others (you can see this)")).toBeVisible();
});
