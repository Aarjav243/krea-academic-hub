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

async function openModules(page: Page) {
  await page.getByRole("button", { name: "Courses" }).click();
  await page.getByRole("link", { name: /^DATA202\(A\)/ }).click();
  await page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: "Modules" }).click();
  await expect(page).toHaveURL(/\/modules$/);
  await page.waitForLoadState("networkidle");
}

test("professor builds a module with a file, a header and a link; the student sees it only once published, and can open the file", async ({ page }) => {
  test.setTimeout(120_000); // a reset, two logins and first-time page compiles
  await reset(page);
  await login(page, /Log in as Professor/);
  await openModules(page);
  await expect(page.getByRole("heading", { name: "Modules", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Module 1:/ })).toBeVisible(); // from the seed

  // a new module, unpublished
  await page.getByRole("button", { name: "+ Module" }).click();
  let dialog = page.getByRole("dialog", { name: "Add module" });
  await dialog.getByLabel("Module name").fill("Week 9 extras");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Module saved.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Week 9 extras" })).toBeVisible();

  // a file (uploaded), a text header and a link, each published
  const addItem = async () => {
    await page.getByRole("button", { name: "Manage Week 9 extras" }).click();
    await page.getByRole("menuitem", { name: "Add item" }).click();
    return page.getByRole("dialog", { name: "Add item" });
  };
  dialog = await addItem();
  await dialog.getByRole("combobox", { name: "Add" }).click();
  await page.getByRole("option", { name: "File" }).click();
  await dialog.locator("input[type=file]").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello class") });
  await dialog.getByLabel("Published").check({ force: true });
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("File added.")).toBeVisible();

  dialog = await addItem();
  await dialog.getByRole("combobox", { name: "Add" }).click();
  await page.getByRole("option", { name: "Text header" }).click();
  await dialog.getByLabel("Header text").fill("Before you start");
  await dialog.getByLabel("Published").check({ force: true });
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Item saved.")).toBeVisible();

  dialog = await addItem();
  await dialog.getByRole("combobox", { name: "Add" }).click();
  await page.getByRole("option", { name: "External link" }).click();
  await dialog.getByLabel("Link title").fill("Class doc");
  await dialog.getByLabel("URL").fill("not a link");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toContainText("http://"); // a bad link is refused and the dialog stays open
  await dialog.getByLabel("URL").fill("https://docs.google.com/document/d/abc");
  await dialog.getByLabel("Published").check({ force: true });
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("link", { name: "Class doc" })).toBeVisible();

  // the student does not see an unpublished module
  await page.context().clearCookies();
  await login(page, /Log in as Student/);
  await openModules(page);
  await expect(page.getByRole("heading", { name: /^Module 1:/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Week 9 extras" })).toHaveCount(0);
  await expect(page.getByText(/Will unlock/)).toBeVisible(); // the seed's last module opens later: locked
  await expect(page.getByRole("button", { name: "+ Module" })).toHaveCount(0);

  // the professor publishes it
  await page.context().clearCookies();
  await login(page, /Log in as Professor/);
  await openModules(page);
  await page.getByRole("button", { name: "Publish Week 9 extras" }).click();
  await expect(page.getByRole("button", { name: "Unpublish Week 9 extras" })).toBeVisible();

  // now the student sees it, and opens the file
  await page.context().clearCookies();
  await login(page, /Log in as Student/);
  await openModules(page);
  await expect(page.getByRole("heading", { name: "Week 9 extras" })).toBeVisible();
  await expect(page.getByText("Before you start")).toBeVisible();
  await page.getByRole("link", { name: "notes.txt" }).click();
  await expect(page.getByText("hello class")).toBeVisible();
});

test("a teacher can collapse everything, move a module, and see every student's progress", async ({ page }) => {
  test.setTimeout(120_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await openModules(page);
  const first = page.getByRole("heading", { level: 2 }).first();
  await expect(first).toContainText("Module 1:");

  await page.getByRole("button", { name: "Manage Module 1: Getting started" }).click();
  await page.getByRole("menuitem", { name: "Move down" }).click();
  await expect(first).toContainText("Module 2:");

  await page.getByRole("button", { name: "Collapse All" }).click();
  await expect(page.getByRole("button", { name: "Expand All" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Reading 1/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Expand All" }).click();
  await expect(page.getByRole("link", { name: /^Reading 1/ })).toBeVisible();

  await page.getByRole("link", { name: "View Progress" }).click();
  await expect(page.getByRole("heading", { name: "Module progress" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Meera Iyer" })).toBeVisible();
});

test("a student cannot reach the progress page or open a file that is not in a published module", async ({ page }) => {
  await login(page, /Log in as Student/);
  await page.getByRole("button", { name: "Courses" }).click();
  await page.getByRole("link", { name: /^DATA202\(A\)/ }).click();
  const course = page.url().replace(/\/?$/, "");
  const res = await page.goto(`${course}/modules/progress`);
  expect(res?.status()).toBeGreaterThanOrEqual(400);
  const file = await page.request.get("/files/1");
  expect([403, 404]).toContain(file.status());
});
