import { expect, test, type Page } from "@playwright/test";

// 9.1: a teacher attaches a PPT/Word/PDF file to an assignment with the editor's Document button.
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

test("professor attaches a PPT to an assignment; the class can open it, another student cannot", async ({ page }) => {
  test.setTimeout(120_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await page.goto("/courses/1351/assignments/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Assignment Name").fill("Slides homework");
  await page.getByRole("button", { name: "Document" }).click();
  const dialog = page.getByRole("dialog", { name: "Upload Document" });
  await dialog.getByLabel("Choose a document").setInputFiles({ name: "week5-slides.pptx", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", buffer: Buffer.from("fake slides") });
  await dialog.getByRole("button", { name: "Upload" }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  await page.getByRole("button", { name: "Save & Publish" }).click();
  await expect(page.getByRole("heading", { name: "Slides homework", level: 1 })).toBeVisible({ timeout: 60_000 });
  const link = page.getByRole("link", { name: "week5-slides.pptx" });
  await expect(link).toBeVisible();
  const href = (await link.getAttribute("href"))!;
  expect(href).toMatch(/^\/files\/\d+$/);
  const assignmentUrl = page.url();

  // a student of the course sees the link on the assignment and can open the file
  await page.context().clearCookies();
  await login(page, /Log in as Student/);
  await page.goto(assignmentUrl);
  await expect(page.getByRole("link", { name: "week5-slides.pptx" })).toBeVisible({ timeout: 60_000 });
  expect((await page.request.get(href)).status()).toBe(200);

  // a student of another course is refused
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill("tenzin.dsilva@demo.krea-hub.test");
  await page.getByLabel("Password").fill("krea-demo");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
  expect((await page.request.get(href)).status()).toBe(403);
});
