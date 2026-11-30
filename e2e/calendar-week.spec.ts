import { expect, test } from "@playwright/test";

// 9.14: the week view is an hourly grid. Read-only, so no reset.
test("the week view puts a class at its hour on the grid", async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.goto("/login");
  await page.getByRole("button", { name: /Log in as Student/ }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
  await page.goto("/calendar?view=week&date=2026-08-26");
  await page.waitForLoadState("networkidle");

  const day = page.getByRole("group", { name: /Wed, 26 Aug 2026/ });
  const cls = day.getByRole("button", { name: /DATA202 class/ }).first();
  await expect(cls).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("09:00", { exact: true })).toBeVisible();

  // the block's top is (start - first hour) x 56 px below the top of its day column
  const start = (await cls.locator("span").first().innerText()).match(/^(\d\d):(\d\d)/)!;
  const mins = Number(start[1]) * 60 + Number(start[2]);
  const box = (await cls.boundingBox())!;
  const col = (await day.boundingBox())!;
  expect(Math.abs(box.y - col.y - ((mins - 8 * 60) * 56) / 60)).toBeLessThan(3);
  await page.screenshot({ path: info.outputPath("calendar-week.png"), fullPage: true });
});
