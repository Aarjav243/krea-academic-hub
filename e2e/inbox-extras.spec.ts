import { expect, test } from "@playwright/test";

// 9.13: mark a conversation unread, and delete it (for the person who deletes only).
test("mark as unread brings the dot back; delete removes the conversation", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/login");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("Demo data is back to the start.")).toBeVisible({ timeout: 90_000 });
  await page.getByRole("button", { name: /Log in as Student/ }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
  await page.goto("/conversations");
  await page.waitForLoadState("networkidle");

  const item = page.getByRole("button", { name: /Notes from last class/ });
  await item.click();
  await expect(page.getByRole("heading", { name: "Notes from last class" })).toBeVisible({ timeout: 30_000 });
  await expect(item).not.toContainText("Unread:"); // opening read it

  await page.getByRole("button", { name: "Mark as unread" }).click();
  await expect(page.getByRole("heading", { name: "Notes from last class" })).toHaveCount(0, { timeout: 30_000 }); // the conversation closes
  await expect(item).toContainText("Unread:");

  await item.click();
  await expect(page.getByRole("heading", { name: "Notes from last class" })).toBeVisible({ timeout: 30_000 });
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(item).toHaveCount(0, { timeout: 30_000 });
  await page.getByRole("button", { name: "Archived", exact: true }).click();
  await expect(item).toHaveCount(0);
});
