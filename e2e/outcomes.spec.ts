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
  await expect(page.getByText("Demo data is back to the start.")).toBeVisible({ timeout: 120_000 });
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

test("outcomes: a teacher adds one and links it to a rubric criterion; a student only reads; stream and course notifications open", async ({ page }) => {
  test.setTimeout(300_000);
  await reset(page);

  // the teacher adds an outcome, then links it from a new rubric
  await login(page, /Log in as Professor/);
  await openTab(page, "Outcomes");
  await expect(page.getByRole("heading", { name: "Outcomes", level: 1 })).toBeVisible();
  const course = page.url().replace(/\/outcomes$/, "");
  await page.getByLabel("Outcome title").fill("Read data");
  await page.getByRole("button", { name: "Add outcome" }).click();
  await expect(page.getByText("Outcome added.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Outcomes" })).toContainText("Read data");
  await page.getByLabel("Outcome title").fill("");
  await page.getByRole("button", { name: "Add outcome" }).click();
  await expect(page.getByText("Give the outcome a title.")).toBeVisible();

  await page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: "Rubrics", exact: true }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: "+ Add Rubric" }).click();
  await page.getByLabel("Rubric Name").fill("Data rubric");
  await page.getByLabel("Criterion 1 description").fill("Loads the file");
  await page.getByRole("combobox", { name: "Criterion 1 outcome (optional)" }).click();
  await page.getByRole("option", { name: "Read data" }).click();
  await page.getByRole("button", { name: "Create Rubric" }).click();
  await expect(page.getByRole("heading", { name: "Data rubric", level: 1 })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("table", { name: "Rubric: Data rubric" })).toContainText("Outcome: Read data");

  // the student can read the list but not change it
  await login(page, /Log in as Student/);
  await page.goto(`${course}/outcomes`); // the menu may hide Outcomes from students; the page itself is open to them
  await expect(page.getByRole("list", { name: "Outcomes" })).toContainText("Read data");
  await expect(page.getByRole("form", { name: "New outcome" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Delete outcome/ })).toHaveCount(0);

  // the course home links to the stream and to the course notifications
  await page.goto(course);
  await page.getByRole("link", { name: "View Course Stream" }).click();
  await expect(page.getByRole("heading", { name: "Course Stream", level: 1 })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("list", { name: "Course stream" })).toContainText("Assignment");
  await page.goBack();
  await page.getByRole("link", { name: "View Course Notifications" }).click();
  await expect(page.getByRole("heading", { name: "Course Notifications", level: 1 })).toBeVisible({ timeout: 60_000 });

  // the teacher deletes the outcome; the rubric stays
  await login(page, /Log in as Professor/);
  await openTab(page, "Outcomes");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete outcome Read data" }).click();
  await expect(page.getByText("Outcome deleted.")).toBeVisible();
  await expect(page.getByText("No outcomes yet")).toBeVisible();
});
