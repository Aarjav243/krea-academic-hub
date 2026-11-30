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
  const link = page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: tab, exact: true });
  // Collaborations is hidden from students by default (Section.navHidden), so go there by address.
  if (await link.count()) await link.click();
  else await page.goto(`${page.url()}/${tab.toLowerCase()}`);
  await expect(page).toHaveURL(new RegExp(`/${tab.toLowerCase()}$`), { timeout: 60_000 });
  await page.waitForLoadState("networkidle");
}

test("course tools 5a: a student edits a shared document, keeps private notes and chats; the teacher sees only the chat", async ({ page }) => {
  test.setTimeout(300_000);
  await reset(page);

  // Collaborations: the seeded document, an edit that is saved, and a new one
  await login(page, /Log in as Student/);
  await openTab(page, "Collaborations");
  const course = page.url().replace(/\/collaborations$/, "");
  await expect(page.getByRole("list", { name: "Collaborations" })).toContainText("Project proposal draft");
  await page.getByRole("link", { name: "Project proposal draft" }).click();
  await expect(page.getByRole("heading", { name: "Project proposal draft", level: 1 })).toBeVisible({ timeout: 60_000 });
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Shared document").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" Added by Meera.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Shared document")).toContainText("Added by Meera.");
  await expect(page.getByText(/Last edited by Meera Iyer/)).toBeVisible();

  await page.goto(`${course}/collaborations`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Title").fill("Reading group");
  await page.getByRole("button", { name: "Start a new collaboration" }).click();
  await expect(page.getByRole("heading", { name: "Reading group", level: 1 })).toBeVisible({ timeout: 60_000 });

  // Notebook: the seeded note, then a new one
  await page.goto(`${course}/notebook`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByLabel("My notes")).toContainText("project proposal deadline");
  await page.getByLabel("My notes").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" Also ask about the viva.");
  await page.getByRole("button", { name: "Save notes" }).click();
  await expect(page.getByText("Notes saved.")).toBeVisible();

  // Chat: seeded messages, then a new one; an empty message is refused
  await page.goto(`${course}/chat`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("log", { name: "Chat messages" })).toContainText("Welcome. Use this room");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Type a message first.")).toBeVisible();
  await page.getByRole("textbox", { name: "Message" }).fill("Hello from Meera");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("log", { name: "Chat messages" })).toContainText("Hello from Meera", { timeout: 30_000 });

  // The teacher sees the chat, but not the student's document or notes
  await login(page, /Log in as Professor/);
  await openTab(page, "Collaborations");
  await expect(page.getByText("No collaborations yet")).toBeVisible();
  await page.goto(`${course}/notebook`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByLabel("My notes")).not.toContainText("viva");
  await page.goto(`${course}/chat`);
  await expect(page.getByRole("log", { name: "Chat messages" })).toContainText("Hello from Meera", { timeout: 30_000 });
});
