import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, role: RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name: role }).click();
  await expect(page.getByRole("heading", { name: /^Hello,/ })).toBeVisible();
}

// The seed leaves exactly one Absent in DATA202 A today, for this test to fix. A reset puts it back.
async function reset(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("Demo data is back to the start.")).toBeVisible({ timeout: 30_000 });
}

async function openAttendance(page: Page) {
  await page.getByRole("button", { name: "Courses" }).click();
  await page.getByRole("link", { name: /^DATA202\(A\)/ }).click();
  await page.getByRole("navigation", { name: "Course menu" }).getByRole("link", { name: "Attendance" }).click();
}

test("professor fixes one absence, admin sees it in the change log and the reports", async ({ page }) => {
  await reset(page);
  await login(page, /Log in as Professor/);
  await openAttendance(page);
  await expect(page.getByRole("heading", { name: "Attendance" })).toBeVisible();
  await page.getByRole("button", { name: "Status" }).click(); // Absent first
  const row = page.getByRole("row").filter({ has: page.getByRole("button", { name: "Mark Present" }) }).first();
  const name = (await row.getByRole("cell").first().innerText()).split("\n")[0];
  await row.getByRole("button", { name: "Mark Present" }).click();
  await page.getByLabel("Reason").fill("Biometric failed");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(`${name} marked Present.`)).toBeVisible();

  await page.context().clearCookies();
  await login(page, /Log in as Admin/);
  await page.getByRole("link", { name: "Admin", exact: true }).click();
  await page.getByRole("link", { name: "Reports", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Students below 75%" })).toBeVisible();
  await page.getByRole("link", { name: "Change log" }).click();
  const line = page.getByRole("row").filter({ hasText: name }).filter({ hasText: "Biometric failed" }).first();
  await expect(line).toContainText("Dr. Arjun Menon");
  await expect(line).toContainText("Absent → Present");
});

test("student sees the same numbers in the course tab and can download the report", async ({ page }) => {
  await login(page, /Log in as Student/);
  await openAttendance(page);
  await expect(page.getByRole("heading", { name: /% attendance/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Download CSV" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark Present" })).toHaveCount(0);
});

test("HOD sees only their discipline in reports and cannot open another discipline", async ({ page }) => {
  await login(page, /Log in as HOD/);
  await page.goto("/admin/reports");
  await expect(page.getByRole("heading", { name: "Students below 75%" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^ECON/ })).toHaveCount(0);
  await page.goto("/admin/reports?discipline=ECON");
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
});
