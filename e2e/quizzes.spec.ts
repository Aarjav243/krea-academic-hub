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

async function pickType(page: Page, name: string) {
  await page.getByRole("combobox", { name: "Question type" }).click();
  await page.getByRole("option", { name, exact: true }).click();
}

test("a classic quiz: build, preview, a student takes it, regrade and Fudge Points", async ({ page }) => {
  test.setTimeout(300_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await openTab(page, "Quizzes");
  await expect(page.getByRole("link", { name: "Practice quiz: warm-up" })).toBeVisible(); // from the seed

  await page.getByRole("link", { name: "+ Quiz", exact: true }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Quiz Title").fill("Chapter check");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Chapter check", level: 1 })).toBeVisible({ timeout: 60_000 });

  // a Multiple Choice question, then a True/False one
  await page.getByRole("button", { name: "+ New Question", exact: true }).click();
  await page.getByLabel("Question", { exact: true }).fill("What is the capital of France?");
  await page.getByLabel("Choice 1", { exact: true }).fill("Lyon");
  await page.getByLabel("Choice 2", { exact: true }).fill("Paris");
  await page.getByLabel("Choice 2 is correct").check({ force: true });
  await page.getByLabel("Points", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Update Question" }).click();
  await expect(page.getByRole("list", { name: "Questions" })).toContainText("What is the capital of France?", { timeout: 60_000 });

  await pickType(page, "True/False");
  await page.getByRole("button", { name: "+ New Question", exact: true }).click();
  await page.getByLabel("Question", { exact: true }).fill("Paris is in France.");
  await page.getByRole("button", { name: "Update Question" }).click();
  await expect(page.getByRole("list", { name: "Questions" })).toContainText("Paris is in France.", { timeout: 60_000 });
  await expect(page.getByText("3 pts · 2 questions")).toBeVisible();

  // a wrong question is refused: a Multiple Choice question with no correct choice
  await pickType(page, "Multiple Choice");
  await page.getByRole("button", { name: "+ New Question", exact: true }).click();
  await page.getByLabel("Question", { exact: true }).fill("Broken");
  await page.getByRole("button", { name: "Update Question" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();

  // the teacher's preview marks the answers but keeps nothing
  await page.getByRole("link", { name: "Preview" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Paris").check({ force: true });
  await page.getByLabel("True", { exact: true }).check({ force: true });
  await page.getByRole("button", { name: "Submit Quiz" }).click();
  await expect(page.getByText("Preview score: 3 / 3")).toBeVisible({ timeout: 60_000 });

  // publish
  await page.getByRole("button", { name: "Back to editing" }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("button", { name: "Unpublish" })).toBeVisible({ timeout: 60_000 });

  // the student takes it: Paris is right, False is wrong
  await login(page, /Log in as Student/);
  await openTab(page, "Quizzes");
  await page.getByRole("link", { name: "Chapter check" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Take the Quiz" }).click();
  await expect(page.getByRole("form", { name: "Quiz" })).toBeVisible({ timeout: 60_000 });
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Answer key")).toHaveCount(0); // no key while taking
  await page.getByLabel("Paris").check({ force: true });
  await page.getByLabel("False", { exact: true }).check({ force: true });
  await page.getByRole("button", { name: "Submit Quiz" }).click();
  await expect(page.getByRole("heading", { name: /Chapter check: attempt 1/ })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Score 2 \/ 3/)).toBeVisible();
  await expect(page.getByText("Answer key").first()).toBeVisible(); // allowed after an attempt

  // one attempt only: no second try
  await page.goto(page.url().replace(/\/attempts\/\d+$/, ""));
  await expect(page.getByRole("button", { name: /Take the Quiz/ })).toHaveCount(0);

  // the teacher regrades the wrong question: everyone gets full credit
  await login(page, /Log in as Professor/);
  await openTab(page, "Quizzes");
  await page.getByRole("link", { name: "Chapter check" }).click();
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await page.getByRole("tab", { name: "Results" }).click();
  await expect(page.getByRole("table", { name: "Quiz results" })).toContainText("Meera Iyer");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: /Full credit.*Paris is in France/ }).click();
  await expect(page.getByRole("table", { name: "Quiz results" })).toContainText("Attempt 1 (3)", { timeout: 60_000 });

  // SpeedGrader: Fudge Points on that attempt
  await page.getByRole("link", { name: "SpeedGrader" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("combobox", { name: "Student" }).click();
  await page.getByRole("option", { name: /Meera Iyer/ }).click();
  await expect(page.getByRole("heading", { name: "Meera Iyer", level: 2 })).toBeVisible();
  await page.getByLabel("Fudge Points for attempt 1").fill("-1");
  await page.getByRole("button", { name: /Save Fudge Points/ }).click();
  await expect(page.getByRole("region", { name: "Quiz" })).toContainText("score 2", { timeout: 60_000 });
  await expect(page.getByRole("region", { name: "Grade history" })).toContainText("2", { timeout: 60_000 });
});

test("New Quizzes: the five tabs, an item bank, and a hot spot and a stimulus question", async ({ page }) => {
  test.setTimeout(300_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await openTab(page, "Quizzes");
  await page.getByRole("link", { name: "+ New Quiz" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Quiz Title").fill("Skills check");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Skills check", level: 1 })).toBeVisible({ timeout: 60_000 });
  for (const t of ["Build", "Settings", "Reports", "Moderate", "Exports"]) await expect(page.getByRole("tab", { name: t })).toBeVisible();

  // a Hot Spot question
  await pickType(page, "Hot Spot");
  await page.getByRole("button", { name: "Add Question" }).click();
  await page.getByLabel("Question", { exact: true }).fill("Click the middle of the globe.");
  await page.getByRole("button", { name: "Update Question" }).click();
  await expect(page.getByRole("list", { name: "Questions" })).toContainText("Click the middle of the globe.", { timeout: 60_000 });

  // a Stimulus question with one True/False question inside it
  await pickType(page, "Stimulus");
  await page.getByRole("button", { name: "Add Question" }).click();
  await page.getByLabel("Passage").fill("Read this short passage about rivers.");
  await page.getByRole("button", { name: "Add a question to the stimulus" }).click();
  await page.getByRole("combobox", { name: "Question 1 type" }).click();
  await page.getByRole("option", { name: "True/False", exact: true }).click();
  await page.getByLabel("Question 1 text").fill("Rivers flow downhill.");
  await page.getByRole("button", { name: "Update Question" }).click();
  await expect(page.getByRole("list", { name: "Questions" })).toContainText("Read this short passage about rivers.", { timeout: 60_000 });

  // the Item Banks tray: the seeded bank opens and shows its questions
  await page.getByRole("button", { name: "Item Banks" }).click();
  await expect(page.getByRole("list", { name: "Item Banks" })).toContainText("Warm-up questions");
  await page.getByRole("button", { name: /Open Warm-up questions/ }).click();
  await expect(page.getByRole("list", { name: "Questions in Warm-up questions" })).toContainText("How many days are in a week?");
  await page.getByRole("button", { name: /^Close/ }).first().click();

  // the other tabs
  await page.getByRole("tab", { name: "Moderate" }).click();
  await expect(page.getByRole("table", { name: "Moderate quiz" })).toContainText("Meera Iyer");
  await page.getByRole("tab", { name: "Exports" }).click();
  await expect(page.getByRole("link", { name: "Download results (CSV)" })).toBeVisible();
  await page.getByRole("tab", { name: "Settings" }).click();
  await expect(page.getByLabel("Quiz Title")).toHaveValue("Skills check");
});

test("a student sees quizzes but gets no editing buttons", async ({ page }) => {
  test.setTimeout(150_000);
  await reset(page);
  await login(page, /Log in as Student/);
  await openTab(page, "Quizzes");
  await expect(page.getByRole("link", { name: "+ Quiz", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Practice quiz: warm-up" })).toBeVisible();
  await page.getByRole("link", { name: "Practice quiz: warm-up" }).click();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("link", { name: "Edit", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Take the Quiz/ })).toBeVisible(); // a practice quiz has no attempt limit
});
