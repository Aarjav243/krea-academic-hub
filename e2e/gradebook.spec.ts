import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

// Batch 4 of phase 3: the full Gradebook (teacher) and the Student Grades page, on DATA202(A) with made-up data.
// Seed facts: Meera Iyer has Assignment 1 = 5.5 and Assignment 2 = 6.5 (each out of 10), so her total starts at 60%.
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

async function openGrades(page: Page) {
  await page.goto("/courses/1351/grades");
  await expect(page.getByRole("heading", { name: "Grades", level: 1 })).toBeVisible({ timeout: 60_000 });
  await page.waitForLoadState("networkidle");
}

const meera = (page: Page) => page.getByRole("row", { name: /Meera Iyer/ });

test("the professor grades a cell, weights the groups, exports and imports, and reads the history", async ({ page }) => {
  test.setTimeout(240_000);
  await reset(page);
  await login(page, /Log in as Professor/);
  await openGrades(page);
  await expect(meera(page)).toContainText("60%");

  // click a cell: a changed old score needs a reason
  await page.getByRole("button", { name: /^Meera Iyer, Assignment 1: 5.5/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: /^Score/ }).fill("8");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText(/reason/i).first()).toBeVisible();
  await dialog.getByRole("textbox", { name: "Reason for the change" }).fill("Re-marked question 3");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Grade saved.")).toBeVisible();
  await expect(meera(page)).toContainText("72.5%");

  // weights: switched on with a 0 weight the total has nothing to show; 40 brings it back
  await page.getByRole("button", { name: "Gradebook Settings" }).click();
  await dialog.getByText("Weight the final grade by assignment groups").click({ force: true });
  await dialog.getByRole("textbox", { name: "Assignments weight (%)" }).fill("0");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Gradebook settings saved.")).toBeVisible();
  await expect(meera(page)).toContainText("–");
  await page.getByRole("button", { name: "Gradebook Settings" }).click();
  await dialog.getByRole("textbox", { name: "Assignments weight (%)" }).fill("40");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Gradebook settings saved.")).toBeVisible();
  await expect(meera(page)).toContainText("72.5%");

  // filters
  await page.getByRole("searchbox", { name: "Search students" }).fill("Meera");
  await expect(page.getByRole("row", { name: /Aditi Goswami/ })).toHaveCount(0);
  await page.getByRole("searchbox", { name: "Search students" }).fill("");

  // export, change one score in the file, import it back
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const file = await (await download).path();
  const lines = readFileSync(file, "utf8").split("\n");
  expect(lines[0]).toContain("Roll no");
  const at = lines.findIndex((l) => l.startsWith("Meera Iyer"));
  const cols = lines[at].split(",");
  cols[2] = "9";
  lines[at] = cols.join(",");
  await page.locator("input[type=file]").setInputFiles({ name: "grades.csv", mimeType: "text/csv", buffer: Buffer.from(lines.join("\n")) });
  await expect(page.getByText("1 grade imported.")).toBeVisible();
  await expect(meera(page)).toContainText("77.5%");

  // history keeps every change, newest first
  await page.getByRole("link", { name: "Gradebook History" }).click();
  await expect(page.getByRole("heading", { name: "Gradebook History", level: 1 })).toBeVisible();
  await expect(page.getByRole("row", { name: /Meera Iyer/ }).first()).toContainText("CSV import");
  await expect(page.getByRole("row", { name: /Re-marked question 3/ })).toBeVisible();

  // individual view
  await page.goto("/courses/1351/gradebook/individual");
  await page.waitForLoadState("networkidle");
  await page.getByRole("combobox", { name: "Student" }).click();
  await page.getByRole("option", { name: "Meera Iyer" }).click();
  await expect(page.getByRole("heading", { name: "Meera Iyer", level: 2 })).toBeVisible();
  await expect(page.getByText("Total: 77.5%")).toBeVisible();
});

test("a student sees only their own grades, a What-If score changes only the screen, and feedback opens in a tray", async ({ page }) => {
  test.setTimeout(240_000);
  await reset(page);

  // the professor leaves a comment on Meera's Assignment 1
  await login(page, /Log in as Professor/);
  await page.goto("/courses/1351/gradebook/individual");
  await page.waitForLoadState("networkidle");
  await page.getByRole("combobox", { name: "Student" }).click();
  await page.getByRole("option", { name: "Meera Iyer" }).click();
  await page.getByRole("link", { name: "Assignment 1" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("textbox", { name: "Add a comment" }).fill("Check your units");
  await page.getByRole("button", { name: "Submit comment" }).click();
  await expect(page.getByText("Check your units")).toBeVisible();

  await login(page, /Log in as Student/);
  await openGrades(page);
  await expect(page.getByText("Total: 60%")).toBeVisible();
  await expect(page.getByRole("link", { name: "Assignment 1" })).toBeVisible();
  await expect(page.getByText("Aditi Goswami")).toHaveCount(0); // no other student, anywhere on the page

  // What-If: the total moves, a reload puts it back
  await page.getByRole("button", { name: "What-If score for Assignment 1" }).click();
  await page.getByRole("textbox", { name: "What-If score for Assignment 1" }).fill("10");
  await page.keyboard.press("Enter");
  await expect(page.getByText(/Total: 82.5%/)).toBeVisible();
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Total: 60%")).toBeVisible();

  // class numbers only, never names
  await page.getByRole("button", { name: "Score Details for Assignment 1" }).click();
  await expect(page.getByRole("img", { name: /Class scores: lowest/ })).toBeVisible();

  // Arrange By: Assignment Group puts a heading above each table
  await page.getByRole("combobox", { name: "Arrange By" }).click();
  await page.getByRole("option", { name: "Assignment Group" }).click();
  await expect(page.getByRole("heading", { name: "Assignments", level: 3 })).toBeVisible();

  // the feedback tray
  await page.getByRole("button", { name: /comment.* on Assignment 1/ }).click();
  await expect(page.getByRole("dialog", { name: "Feedback" })).toContainText("Check your units");

  // pages for staff are not for students
  await page.goto("/courses/1351/gradebook/history");
  await expect(page.getByText(/could not be found/i)).toBeVisible();
  await page.goto("/courses/1351/gradebook/individual");
  await expect(page.getByText(/could not be found/i)).toBeVisible();
});
