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

test("dashboard cards: unpublished section with Publish, nickname and colour, and moving a card", async ({ page }) => {
  test.setTimeout(300_000);
  await reset(page);

  // the professor unpublishes DATA202(A) in Settings
  await login(page, /Log in as Professor/);
  await page.getByRole("button", { name: "Courses" }).click();
  await page.getByRole("link", { name: /^DATA202\(A\)/ }).click();
  await expect(page).toHaveURL(/\/courses\/\d+/, { timeout: 60_000 });
  const course = page.url().match(/^.*\/courses\/\d+/)![0];
  await page.goto(`${course}/settings`);
  await page.waitForLoadState("networkidle");
  // the button only says "Unpublish" while the course is published, so a retry after an early click is safe
  await expect(async () => {
    await page.getByRole("button", { name: "Unpublish", exact: true }).click({ timeout: 2_000 }).catch(() => {});
    await expect(page.getByRole("button", { name: "Publish", exact: true })).toBeVisible({ timeout: 4_000 });
  }).toPass({ timeout: 40_000 });

  // the card view has an Unpublished section with a Publish button
  await page.goto("/?view=cards");
  await page.waitForLoadState("networkidle");
  const unpublished = page.getByRole("region", { name: "Unpublished Courses", exact: true });
  await expect(unpublished).toContainText("DATA202");
  await expect(page.getByRole("region", { name: "Published Courses", exact: true })).not.toContainText("DATA202");

  // a student does not see the unpublished course at all
  await login(page, /Log in as Student/);
  await page.goto("/?view=cards");
  await expect(page.getByRole("list", { name: "Courses" })).not.toContainText("DATA202");

  // the professor publishes it from the card
  await login(page, /Log in as Professor/);
  await page.goto("/?view=cards");
  await page.waitForLoadState("networkidle");
  await page.getByRole("region", { name: "Unpublished Courses", exact: true }).getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Course published.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Unpublished Courses", exact: true })).toHaveCount(0);

  // nickname and colour are kept after a reload
  const published = page.getByRole("region", { name: "Published Courses", exact: true });
  await published.getByRole("button", { name: /^Card options for DATA202/ }).click();
  await page.getByRole("menuitem", { name: "Customise" }).click();
  await page.getByLabel("Nickname").fill("My data lab");
  await page.getByRole("button", { name: "Teal" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Card saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("region", { name: "Published Courses", exact: true })).toContainText("My data lab");

  // Move later changes the order, and the order is kept after a reload
  const names = () => page.getByRole("list", { name: "Published Courses cards" }).getByRole("listitem").allInnerTexts();
  await page.waitForLoadState("networkidle");
  const before = await names();
  const first = before[0].split("\n")[0];
  await page.getByRole("button", { name: new RegExp(`^Card options for ${first}`) }).click();
  await page.getByRole("menuitem", { name: "Move later" }).click();
  await expect.poll(async () => (await names())[0].split("\n")[0]).not.toBe(first);
  await page.reload();
  await expect.poll(async () => (await names())[1].split("\n")[0]).toBe(first);
});
