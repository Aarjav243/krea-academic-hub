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

const openAdmin = async (page: Page, tab?: string) => {
  await page.getByRole("link", { name: "Admin", exact: true }).click();
  await page.waitForURL("**/admin"); // the dashboard has a "Courses" tab too, so wait before clicking tabs
  if (tab) await page.getByRole("link", { name: tab, exact: true }).click();
  await page.waitForLoadState("networkidle");
};

test("admin: overview, add a student, remove and restore them, create a course and a term", async ({ page }) => {
  test.setTimeout(120_000); // long story, and the first run compiles pages
  await reset(page);
  await login(page, /Log in as Admin/);

  // 6.5 overview
  await openAdmin(page);
  await expect(page.getByRole("region", { name: "Counts" })).toContainText("Students");
  await expect(page.getByRole("region", { name: "Final grades" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Leave waiting" })).toBeVisible();

  // 6.1 add a student
  await page.getByRole("link", { name: "Users", exact: true }).click();
  await page.waitForLoadState("networkidle");
  const add = page.getByRole("region", { name: "Add a person" });
  await add.getByLabel("Full name").fill("Zed Quill");
  await add.getByLabel("Batch year").fill("2026");
  await add.getByRole("button", { name: "Add person" }).click();
  await expect(page.getByText("Person added.")).toBeVisible();
  await page.getByLabel("Search people").fill("Zed Quill");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("link", { name: "Zed Quill" }).click();
  await expect(page.getByRole("region", { name: "Person" })).toContainText("zed.quill@demo.krea-hub.test");
  await expect(page.getByRole("region", { name: "Person" })).toContainText(/SIASUG2026-251/); // the seed has 250 students in batch 2026

  // remove needs a reason, then the person cannot log in
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Remove person" }).click();
  await expect(page.getByText("Give a reason.")).toBeVisible();
  await page.getByPlaceholder("Reason", { exact: true }).fill("Left Krea");
  await page.getByRole("button", { name: "Remove person" }).click();
  await expect(page.getByText("Person removed.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Restore person" })).toBeVisible();
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill("zed.quill@demo.krea-hub.test");
  await page.getByLabel("Password").fill("krea-demo");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByText("Wrong email or password.")).toBeVisible();

  // 6.2 a course, 6.3 a term
  await login(page, /Log in as Admin/);
  await openAdmin(page, "Courses");
  const make = page.getByRole("region", { name: "Create a course" });
  await make.getByLabel("Course code").fill("TEST901");
  await make.getByLabel("Course title").fill("Pitch Demo Course");
  await make.getByLabel("Number of sections").fill("0");
  await make.getByRole("button", { name: "Create course" }).click();
  await expect(page.getByText("Course created.")).toBeVisible();
  await page.getByLabel("Search courses").fill("TEST901");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("row").filter({ hasText: "TEST901" })).toContainText("Pitch Demo Course");

  await page.getByRole("link", { name: "Terms", exact: true }).click();
  await page.waitForLoadState("networkidle");
  const term = page.getByRole("region", { name: "Terms" });
  await term.getByLabel("Term name").fill("2031-32 T1");
  await term.getByLabel("Starts").fill("2031-07-06");
  await term.getByLabel("Ends").fill("2031-09-18");
  await term.getByRole("button", { name: "Create term" }).click();
  await expect(page.getByText("Term created.")).toBeVisible();
  await expect(term).toContainText("2031-32 T1");

  // the change log shows who did it
  await page.getByRole("link", { name: "Change log", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "Zed Quill" }).filter({ hasText: "Left Krea" }).first()).toContainText("Rahul Verma");
});

test("admin: edit a term and a discipline", async ({ page }) => {
  await reset(page);
  await login(page, /Log in as Admin/);
  await openAdmin(page, "Terms");

  // rename a new term and move its end; a clashing date is refused
  const terms = page.getByRole("region", { name: "Terms" });
  await terms.getByLabel("Term name").fill("2032-33 T1");
  await terms.getByLabel("Starts").fill("2032-07-05");
  await terms.getByLabel("Ends").fill("2032-09-17");
  await terms.getByRole("button", { name: "Create term" }).click();
  await expect(page.getByText("Term created.")).toBeVisible();
  await terms.getByRole("button", { name: "Edit term 2032-33 T1" }).click();
  await terms.getByLabel("New start date").fill("2020-01-01");
  await terms.getByRole("button", { name: "Save" }).click();
  await expect(terms.getByRole("alert")).toContainText("overlap");
  await terms.getByLabel("New start date").fill("2032-07-05");
  await terms.getByLabel("Rename term").fill("2032-33 Monsoon");
  await terms.getByLabel("New end date").fill("2032-09-24");
  await terms.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Term saved.")).toBeVisible();
  await expect(terms.getByRole("row").filter({ hasText: "2032-33 Monsoon" })).toContainText("24 Sep");

  // disciplines have their own tab (9.7); the Terms page no longer holds them
  await expect(page.getByRole("region", { name: "Disciplines" })).toHaveCount(0);
  await page.getByRole("link", { name: "Disciplines", exact: true }).click();
  await page.waitForLoadState("networkidle");

  // rename a discipline: the code stays
  const disciplines = page.getByRole("region", { name: "Disciplines" });
  await disciplines.getByLabel("Discipline code").fill("LING");
  await disciplines.getByLabel("Discipline name").fill("Linguistics");
  await disciplines.getByRole("button", { name: "Create discipline" }).click();
  await expect(page.getByText("Discipline created.")).toBeVisible();
  await disciplines.getByRole("button", { name: "Edit discipline Linguistics" }).click();
  await disciplines.getByLabel("Rename discipline").fill("Language Studies");
  await disciplines.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Discipline saved.")).toBeVisible();
  await expect(disciplines.getByRole("row").filter({ hasText: "Language Studies" })).toContainText("LING");
});

test("HOD: sees people and courses of the own discipline, no Terms tab, no add or remove", async ({ page }) => {
  await login(page, /Log in as HOD/);
  await openAdmin(page, "Users");
  await expect(page.getByRole("link", { name: "Terms", exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Add a person" })).toHaveCount(0);
  await page.getByRole("link", { name: "Courses", exact: true }).click();
  await page.waitForLoadState("networkidle");
  const choices = page.getByLabel("Discipline", { exact: true }).locator("option");
  await expect(choices).toHaveCount(2); // "All disciplines" and their own
  await expect(page.getByLabel("Course discipline").locator("option")).toHaveCount(1); // no Core (KCCS) for a HOD
  await page.goto("/admin/terms");
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
});

test("professor and student have no admin area", async ({ page }) => {
  await login(page, /Log in as Professor/);
  await page.goto("/admin/users");
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
  await page.context().clearCookies();
  await login(page, /Log in as Student/);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
});
