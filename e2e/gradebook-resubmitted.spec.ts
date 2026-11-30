import { expect, test, type Page } from "@playwright/test";

// 9.12: a student who hands in again after being graded shows as "Resubmitted" in the gradebook.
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

const file = (name: string) => ({ name, mimeType: "text/plain", buffer: Buffer.from(name) });

test("a graded student who hands in again shows under the Resubmitted filter", async ({ page }) => {
  test.setTimeout(240_000);
  await reset(page);

  // the professor publishes an assignment
  await login(page, /Log in as Professor/);
  await page.goto("/courses/1351/assignments/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Assignment Name").fill("Resubmit test");
  await page.getByRole("button", { name: "Save & Publish" }).click();
  await expect(page.getByRole("heading", { name: "Resubmit test", level: 1 })).toBeVisible({ timeout: 60_000 });
  await page.waitForLoadState("networkidle");
  const assignmentUrl = page.url();

  // the student hands in
  await login(page, /Log in as Student/);
  await page.goto(assignmentUrl);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Start Assignment" }).click();
  await page.locator("input[type=file]").setInputFiles(file("first.txt"));
  await page.getByRole("button", { name: "Submit Assignment" }).click();
  await expect(page.getByTestId("confetti")).toBeVisible();

  // the professor grades it
  await login(page, /Log in as Professor/);
  await page.goto(assignmentUrl);
  await page.getByRole("link", { name: "SpeedGrader" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("combobox", { name: "Student" }).click();
  await page.getByRole("option", { name: /Meera Iyer/ }).click();
  await expect(page.getByRole("heading", { name: "Meera Iyer", level: 2 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("textbox", { name: "Score" }).fill("7");
  await page.getByRole("button", { name: "Save grade" }).click();
  await expect(page.getByText("Grade saved.")).toBeVisible();

  // the student hands in again
  await login(page, /Log in as Student/);
  await page.goto(assignmentUrl);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "New Attempt" }).click();
  await page.locator("input[type=file]").setInputFiles(file("second.txt"));
  await page.getByRole("button", { name: "Submit Assignment" }).click();
  await expect(page.getByTestId("confetti")).toBeVisible();

  // the professor filters the gradebook by Resubmitted
  await login(page, /Log in as Professor/);
  await page.goto("/courses/1351/grades");
  await expect(page.getByRole("heading", { name: "Grades", level: 1 })).toBeVisible({ timeout: 60_000 });
  await page.waitForLoadState("networkidle");
  await page.getByRole("combobox", { name: "Status" }).click();
  await page.getByRole("option", { name: "Resubmitted" }).click();
  await expect(page.getByRole("row", { name: /Meera Iyer/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Aditi Goswami/ })).toHaveCount(0);
});
