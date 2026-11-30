import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, role: RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name: role }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
}

async function reset(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("Demo data is back to the start.")).toBeVisible({ timeout: 120_000 });
}

test("account: profile, notices, shared content, history, and global announcements", async ({ page }) => {
  test.setTimeout(300_000);
  await reset(page);

  // the admin posts a global announcement
  await login(page, /Log in as Admin/);
  await page.goto("/admin/announcements");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("list", { name: "Global announcements" })).toContainText("Welcome to the demo term"); // from the seed
  await page.getByLabel("Title").fill("Library closed Friday");
  await page.getByRole("button", { name: "Post announcement" }).click();
  await expect(page.getByText(/^Posted\./)).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Global announcement: Library closed Friday" })).toBeVisible();

  // the student: banner, profile, a notice turned off, History
  await page.context().clearCookies();
  await login(page, /Log in as Student/);
  await expect(page.getByRole("region", { name: "Global announcement: Welcome to the demo term" })).toBeVisible();
  await page.goto("/admin/announcements");
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();

  await page.goto("/account/profile");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Pronouns").fill("she/her");
  await page.getByLabel("Bio").fill("Second year, data science.");
  await page.getByLabel("Link 1 title").fill("Portfolio");
  await page.getByLabel("Link 1 address").fill("https://example.com/meera");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Pronouns")).toHaveValue("she/her");
  await expect(page.getByLabel("Link 1 address")).toHaveValue("https://example.com/meera");

  await page.goto("/account/notifications");
  await page.waitForLoadState("networkidle");
  await page.getByRole("checkbox", { name: "Grade posted or changed" }).click({ force: true });
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Grade posted or changed" })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: "New assignment" })).toBeChecked();

  await page.goto("/account/qr");
  await expect(page.getByRole("img", { name: "Demo QR picture, not a real code" })).toBeVisible();
  await page.goto("/account/history");
  await expect(page.getByRole("navigation", { name: "Account sections" }).getByRole("link", { name: "History" })).toHaveAttribute("aria-current", "page");

  // the TA: the item the professor shared is waiting; preview it, then import it into the course
  await page.context().clearCookies();
  await login(page, /Log in as TA/);
  await page.goto("/account/shared");
  await page.waitForLoadState("networkidle");
  const shared = page.getByRole("list", { name: "Shared content" });
  await expect(shared).toContainText("From Dr. Arjun Menon");
  await shared.getByRole("link", { name: "Preview" }).click();
  await expect(page).toHaveURL(/\/courses\/\d+\/(pages|modules)/);
  await page.goBack();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Import" }).click();
  await expect(page.getByText("Imported as an unpublished module.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Nothing shared with you")).toBeVisible();
});
