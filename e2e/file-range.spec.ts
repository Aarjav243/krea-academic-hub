import { expect, test } from "@playwright/test";

// 9.16: a file is streamed, and a Range request gets only the asked bytes (so big videos can seek).
test("a file answers Range requests with 206 and the right bytes", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/login");
  await page.getByRole("button", { name: /Log in as Professor/ }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
  await page.goto("/courses/1351/assignments/new");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Document" }).click();
  const dialog = page.getByRole("dialog", { name: "Upload Document" });
  const text = "0123456789".repeat(10); // 100 bytes
  await dialog.getByLabel("Choose a document").setInputFiles({ name: "range-test.txt", mimeType: "text/plain", buffer: Buffer.from(text) });
  await dialog.getByRole("button", { name: "Upload" }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  const href = (await page.getByRole("link", { name: "range-test.txt" }).getAttribute("href"))!;
  expect(href).toMatch(/^\/files\/\d+$/);

  const full = await page.request.get(href);
  expect(full.status()).toBe(200);
  expect(full.headers()["accept-ranges"]).toBe("bytes");
  expect(await full.text()).toBe(text);

  const part = await page.request.get(href, { headers: { Range: "bytes=10-19" } });
  expect(part.status()).toBe(206);
  expect(part.headers()["content-range"]).toBe("bytes 10-19/100");
  expect(await part.text()).toBe(text.slice(10, 20));

  const tail = await page.request.get(href, { headers: { Range: "bytes=-5" } });
  expect(tail.status()).toBe(206);
  expect(await tail.text()).toBe(text.slice(95));

  const bad = await page.request.get(href, { headers: { Range: "bytes=500-" } });
  expect(bad.status()).toBe(416);
  expect(bad.headers()["content-range"]).toBe("bytes */100");
});
