import { expect, test } from "@playwright/test";

test("shared components work: sort, page, menu, toast, modal, tabs, assign-to, editor", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /Log in as Student/ }).click();
  await page.getByRole("heading", { name: /^Hello,/ }).waitFor();
  await page.goto("/styleguide");

  // sortable table: 3 rows per page, click Score twice
  const rows = page.getByRole("table", { name: "People" }).locator("tbody tr");
  await expect(rows).toHaveCount(3);
  await page.getByRole("button", { name: /Score/ }).click();
  await expect(rows.first()).toContainText("Kabir Sinha"); // lowest score first
  await page.getByRole("button", { name: /Score/ }).click();
  await expect(rows.first()).toContainText("Aarav Patel"); // highest first
  await page.getByRole("button", { name: "2" }).click();
  await expect(rows).toHaveCount(2);

  // kebab menu and toast
  await page.getByRole("button", { name: /Actions for/ }).first().click();
  await page.getByRole("menuitem", { name: "Message" }).click();
  await expect(page.getByText(/^Messaged /)).toBeVisible();

  // modal and tabs
  await page.getByRole("button", { name: "Open modal" }).click();
  await expect(page.getByText("This is a modal.")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("tab", { name: "Second" }).click();
  await expect(page.getByText("Second tab body")).toBeVisible();

  // Assign To
  await page.getByLabel("Assign To").fill("Section A");
  await page.getByRole("option", { name: "Section A" }).click();
  await expect(page.getByText("Section A").first()).toBeVisible();

  // editor: type, bold, and the saved HTML has it
  const editor = page.getByLabel("Body", { exact: true }).first();
  await editor.click();
  await editor.press("Control+A");
  await page.keyboard.type("Hello there");
  await page.keyboard.press("Control+A");
  await page.getByRole("button", { name: "Bold" }).click();
  await expect(page.getByTestId("html")).toContainText("<strong>Hello there</strong>");
  await expect(page.getByText("2 words")).toBeVisible();

  // date picker: the calendar popup opens and a day can be picked
  const dateBox = page.getByLabel("Date").first();
  await dateBox.scrollIntoViewIfNeeded();
  const box = (await dateBox.boundingBox())!;
  await page.mouse.click(box.x + box.width - 20, box.y + box.height / 2); // the small calendar icon inside the field
  await page.getByRole("option", { name: /^\d+ [A-Za-z]+ \d{4}$/ }).nth(10).click();
  await expect(page.getByLabel("Date").first()).not.toHaveValue("");

  // editor: link and image dialogs
  await page.getByRole("button", { name: "Link", exact: true }).last().click();
  await page.getByLabel("Text to display").fill("Krea");
  await page.getByLabel("Link", { exact: true }).fill("https://example.com");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("html")).toContainText('<a target="_blank" rel="noopener noreferrer nofollow" href="https://example.com">Krea</a>');
  await page.getByRole("button", { name: "Image", exact: true }).last().click();
  await page.getByRole("tab", { name: "URL" }).click();
  await page.getByLabel("Image URL").fill("https://example.com/a.png");
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByTestId("html")).toContainText('<img src="https://example.com/a.png"');
});
