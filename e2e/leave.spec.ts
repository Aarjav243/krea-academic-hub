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

test("student asks for leave, the professor and then the admin approve, and the absence turns into Leave", async ({ page }) => {
  await reset(page);
  await login(page, /Log in as Student/);
  await page.getByRole("link", { name: "Attendance" }).click();
  const card = page.getByRole("region", { name: /^DATA202/ });
  await expect(card.getByText("Eligible", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "My Absence" }).click();

  const missed = page.getByRole("row").filter({ hasText: "DATA202" }).filter({ has: page.getByRole("link", { name: "Apply for leave" }) }).first();
  await missed.getByRole("link", { name: "Apply for leave" }).click();
  await expect(page).toHaveURL(/from=/); // the form is rebuilt for the new date; typing before that is lost
  await page.waitForLoadState("networkidle"); // let the form finish loading, or Send would submit it the old way
  await page.getByLabel("Reason").fill("Fever, doctor's note kept");
  await page.locator("input[type=file]").setInputFiles({ name: "note.txt", mimeType: "text/plain", buffer: Buffer.from("Seen by Dr. Rao") });
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Your leave request was sent.")).toBeVisible();
  const mine = page.getByRole("row").filter({ hasText: "Fever, doctor's note kept" });
  await expect(mine).toContainText("File: note.txt");
  await expect(mine).toContainText("Pending");
  await expect(mine).toContainText("Waiting for the professor");

  await page.context().clearCookies();
  await login(page, /Log in as Professor/);
  await page.goto("/admin/leave");
  const inQueue = page.getByRole("row").filter({ hasText: "Meera Iyer" }).filter({ hasText: "Fever" });
  await inQueue.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Request approved.")).toBeVisible();
  await expect(inQueue).toContainText("Approved by Dr. Arjun Menon");
  await expect(inQueue).toContainText("Pending"); // the admin still has to approve
  await expect(inQueue.getByRole("button", { name: "Approve" })).toHaveCount(0);

  await page.context().clearCookies();
  await login(page, /Log in as Admin/);
  await page.goto("/admin/leave");
  await page.getByRole("row").filter({ hasText: "Meera Iyer" }).filter({ hasText: "Fever" }).getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Request approved.")).toBeVisible();

  await page.context().clearCookies();
  await login(page, /Log in as Student/);
  await page.goto("/leave");
  await expect(page.getByRole("row").filter({ hasText: "Fever, doctor's note kept" })).toContainText("Approved");
  await expect(page.getByRole("row").filter({ hasText: "DATA202" }).filter({ has: page.getByRole("link", { name: "Apply for leave" }) })).toHaveCount(0);
});

test("a professor sets the attendance marks rule and the Grades tab shows the Attendance column", async ({ page }) => {
  await reset(page);
  await login(page, /Log in as Professor/);
  await page.getByRole("button", { name: "Courses" }).click();
  await page.getByRole("link", { name: /^DATA202\(A\)/ }).click();
  const menu = page.getByRole("navigation", { name: "Course menu" });
  await menu.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("combobox", { name: "Attendance marks" }).click();
  await page.getByRole("option", { name: "Per class attended" }).click();
  await page.getByLabel("Marks per class").fill("1");
  await page.getByLabel("Maximum marks").fill("10");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Attendance marks saved.")).toBeVisible();
  await menu.getByRole("link", { name: "Grades" }).click();
  await expect(page.getByRole("heading", { name: "Grades" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Attendance" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Meera Iyer" })).toContainText("%");
});

test("a student cannot open the leave queue, and a TA has none", async ({ page }) => {
  await login(page, /Log in as Student/);
  await page.goto("/admin/leave");
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
  await page.context().clearCookies();
  await login(page, /Log in as TA/);
  await page.goto("/admin/leave");
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
});
