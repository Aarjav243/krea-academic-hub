import { expect, test, type Page } from "@playwright/test";

// 9.11: unread marks, the topic menu, and a file attached to a post.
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

test("unread marks, the topic menu and an attachment on a post", async ({ page }) => {
  test.setTimeout(180_000);
  await reset(page);
  await login(page, /Log in as Student/);
  await page.goto("/courses/1351/discussions");
  await page.waitForLoadState("networkidle");
  await expect(page.getByText(/\d+ unread/).first()).toBeVisible({ timeout: 60_000 }); // the list shows it
  await page.getByRole("link", { name: "Introduce yourself" }).click();
  await expect(page).toHaveURL(/\/discussions\/\d+$/, { timeout: 60_000 });
  await page.waitForLoadState("networkidle");
  const discussionUrl = page.url();

  // every post by someone else starts unread; "Mark All as Read" clears them; "Mark as Unread" brings one back
  await expect(page.getByText("Unread", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Discussion actions" }).click();
  await page.getByRole("menuitem", { name: "Mark All as Read" }).click();
  await expect(page.getByText("Unread", { exact: true })).toHaveCount(0, { timeout: 30_000 });
  await page.getByRole("button", { name: "Mark as Unread" }).first().click();
  await expect(page.getByText("Unread", { exact: true })).toHaveCount(1, { timeout: 30_000 });
  // a student has no staff entries in the topic menu
  await page.getByRole("button", { name: "Discussion actions" }).click();
  await expect(page.getByRole("menuitem", { name: "Pin" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // a post with a file
  await page.getByLabel("Add a post", { exact: true }).fill("Here are my notes.");
  await page.getByLabel("Attach a file to your post").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("my notes") });
  await page.getByRole("button", { name: "Post Reply" }).last().click();
  const link = page.getByRole("link", { name: "notes.txt" });
  await expect(link).toBeVisible({ timeout: 60_000 });
  const href = (await link.getAttribute("href"))!;
  expect(href).toMatch(/^\/files\/\d+$/);
  expect((await page.request.get(href)).status()).toBe(200); // the author

  // the professor of the course can open it; a student of another course cannot
  await login(page, /Log in as Professor/);
  await page.goto(discussionUrl);
  await expect(page.getByRole("link", { name: "notes.txt" })).toBeVisible({ timeout: 60_000 });
  expect((await page.request.get(href)).status()).toBe(200);
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill("tenzin.dsilva@demo.krea-hub.test");
  await page.getByLabel("Password").fill("krea-demo");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
  expect((await page.request.get(href)).status()).toBe(403);
});
