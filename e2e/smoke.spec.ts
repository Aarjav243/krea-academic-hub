import { expect, test } from "@playwright/test";

test("login page opens", async ({ page }) => {
  const res = await page.goto("/login");
  expect(res?.ok()).toBe(true);
  await expect(page.getByText("Demo login, not the real Krea login")).toBeVisible();
});

test("signed-out visitor is sent to the login page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
});

test("one-click student login, then sign out", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /Log in as Student/ }).click();
  await page.getByRole("button", { name: "Account" }).click(); // the name is shown in the Account tray
  await expect(page.getByText("Meera Iyer", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("email and password login, and a wrong password is refused", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("rahul.verma@demo.krea-hub.test");
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByText("Wrong email or password.")).toBeVisible();
  await page.getByLabel("Password").fill("krea-demo");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.getByRole("button", { name: "Account" }).click(); // the name is shown in the Account tray

  await expect(page.getByText("Rahul Verma", { exact: true })).toBeVisible();
});
