/**
 * End-to-end smoke test of the three flows on a phone-sized screen:
 * take inventory, shop a store, and manage the stock list.
 *
 * It changes data, so run it only against a freshly reset local database:
 *
 *   npm run db:reset        # local databases only
 *   npm run dev             # in another terminal
 *   npm run test:e2e
 *
 * Needs Playwright (`npm i -D playwright && npx playwright install chromium`).
 * BASE_URL overrides the default http://localhost:3000.
 *
 * Note: with Cache Components, Next.js keeps recently visited pages in the DOM
 * (hidden) to preserve their state. Always scope text/role queries to visible
 * elements, or they can match a stale hidden page.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL || "http://localhost:3000";

// A small solid-colour PNG, used to exercise the photo upload.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAUUlEQVR42u3PMQ0AMAgAMJgaROA/yJoKDpLWQXO64rIXxwkICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAjs+82EAawe5o/VAAAAAElFTkSuQmCC",
  "base64",
);

(async () => {
  const photoPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "kitchen-e2e-")), "photo.png");
  fs.writeFileSync(photoPath, PNG);

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const problems = [];
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") problems.push(`${m.type()}: ${m.text().slice(0, 300)}`);
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));

  const settle = async () => {
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(400);
  };
  const open = async (url) => {
    await page.goto(BASE + url);
    await settle();
  };
  const visible = (locator) => locator.filter({ visible: true });
  const card = (name) => visible(page.locator("li", { has: page.getByRole("heading", { name, exact: true }) }));
  const step = (name) => console.log(`ok  ${name}`);

  /* ---------------------------- Inventory ---------------------------- */
  await open("/inventory");
  await visible(page.getByRole("link", { name: /^Fridge/ })).click();
  await page.waitForURL(/inventory\/\d+/);
  await settle();
  await card("Soy Sauce").getByRole("button", { name: "None" }).click();
  await card("Mayonnaise").getByRole("button", { name: "1", exact: true }).click();
  await card("Whole Milk").getByRole("button", { name: "1", exact: true }).click();
  await settle();
  await visible(page.getByText("3 of 3 counted")).waitFor();
  step("count a section with one tap per item");

  await visible(page.getByRole("link", { name: /Next: Back Fridge/ })).click();
  await settle();
  await card("Iced Coffee").getByRole("button", { name: "1", exact: true }).click();
  await settle();
  await visible(page.getByRole("button", { name: /Mark the other 1 as fully stocked/ })).click();
  await settle();
  await visible(page.getByText("2 of 2 counted")).waitFor();
  step("mark the rest of a section as fully stocked");

  await visible(page.getByRole("link", { name: /Next: Freezer/ })).click();
  await settle();
  await visible(page.getByRole("link", { name: /Next: Pantry/ })).click(); // empty section still leads onward
  await settle();
  await card("Jasmine Rice").getByRole("button", { name: "None" }).click();
  await card("Ketchup").getByRole("button", { name: "None" }).click();
  await settle();
  await visible(page.getByRole("link", { name: "Finish" })).click();
  await page.waitForURL(/\/inventory$/);
  await settle();
  step("walk section to section through to the end");

  /* ----------------------------- Shopping ---------------------------- */
  await open("/shop");
  await visible(page.getByRole("link", { name: /^Publix/ })).click();
  await page.waitForURL(/shop\/\d+/);
  await settle();
  const groups = async () =>
    (await page.locator("section h2:visible").allTextContents()).map((text) => text.replace(/\d+\/\d+$/, ""));
  assert.deepEqual(await groups(), ["Beverages", "Condiments & Sauces"]);
  step("shopping list is grouped in the store's aisle order");

  await visible(page.getByRole("switch")).click();
  await settle();
  assert.deepEqual(await groups(), ["Dairy & Eggs", "Beverages", "Pantry & Dry Goods", "Condiments & Sauces"]);
  step("items usually bought elsewhere can be included");

  await visible(page.getByRole("checkbox", { name: /Soy Sauce/ })).click();
  await visible(page.getByRole("checkbox", { name: /Iced Coffee/ })).click();
  await visible(page.getByRole("checkbox", { name: /Whole Milk/ })).click();
  await settle();
  await visible(page.getByRole("button", { name: /Done shopping · restock 3 items/ })).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Finish trip" }).click();
  await visible(page.getByText("3 items marked as restocked.")).waitFor();
  await settle();
  assert.equal(await visible(page.getByRole("checkbox", { name: /Soy Sauce/ })).count(), 0);
  assert.equal(await visible(page.getByRole("checkbox", { name: /Ketchup/ })).count(), 1);
  step("finishing a trip restocks what was in the cart and keeps the rest");

  /* ---------------------------- Stock list --------------------------- */
  await open("/manage");
  await visible(page.locator('section[aria-label="Freezer"]')).getByRole("link", { name: "Add" }).click();
  await page.waitForURL(/items\/new/);
  await settle();
  assert.equal(await visible(page.getByRole("combobox", { name: "Kitchen section" })).textContent(), "Freezer");
  await page.locator("input[type=file]").last().setInputFiles(photoPath);
  await visible(page.getByText("Change photo")).waitFor({ timeout: 15000 });
  await visible(page.getByLabel("Item name")).fill("Sparkling Water");
  await visible(page.getByLabel("Brand")).fill("LaCroix");
  await visible(page.getByLabel("Size")).fill("12 oz can");
  for (let i = 0; i < 7; i++) await visible(page.getByRole("button", { name: "One more" })).click();
  await visible(page.getByRole("combobox", { name: "Usual store" })).click();
  await page.getByRole("option", { name: "Publix" }).click();
  await visible(page.getByRole("combobox", { name: "Store department" })).click();
  await page.getByRole("option", { name: "Beverages" }).click();
  await visible(page.getByLabel("Whole Foods")).click();
  await visible(page.getByRole("button", { name: "Save and add another" })).click();
  await visible(page.getByText(/Ready for the next one/)).waitFor();
  assert.equal(await visible(page.getByLabel("Item name")).inputValue(), "");
  step("add an item with a photo, then keep going with the next one");

  await visible(page.getByRole("button", { name: "Save item" })).click();
  await visible(page.getByText("Give the item a name.")).waitFor();
  await visible(page.getByLabel("Item name")).fill("Frozen Peas");
  await visible(page.getByRole("button", { name: "Save item" })).click();
  await page.waitForURL(/\/manage$/);
  await settle();
  step("a nameless item is rejected, a named one saves");

  await open("/inventory");
  await visible(page.getByRole("link", { name: /^Freezer/ })).click();
  await settle();
  for (let i = 0; i < 3; i++) await card("Sparkling Water").getByRole("button", { name: "One more" }).click();
  await settle();
  await card("Sparkling Water").getByText("3 / 8").waitFor();
  await card("Sparkling Water").getByText("Buy 5").waitFor();
  step("large stock levels use a stepper");

  await open("/manage");
  await visible(page.getByRole("link", { name: /Frozen Peas/ })).click();
  await page.waitForURL(/items\/\d+/);
  await settle();
  await visible(page.getByLabel("Brand")).fill("Birds Eye");
  await visible(page.getByRole("button", { name: "Save changes" })).click();
  await page.waitForURL(/\/manage$/);
  await settle();
  await visible(page.getByRole("link", { name: /Frozen Peas.*Birds Eye/ })).click();
  await page.waitForURL(/items\/\d+/);
  await settle();
  await visible(page.getByRole("button", { name: "Delete item" })).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete item" }).click();
  await page.waitForURL(/\/manage$/);
  await settle();
  assert.equal(await visible(page.getByRole("link", { name: /Frozen Peas/ })).count(), 0);
  step("edit and delete an item");

  await open("/manage/sections");
  await visible(page.getByLabel("New section name")).fill("Spice Drawer");
  await visible(page.getByRole("button", { name: "Add" })).click();
  await settle();
  await visible(page.getByRole("button", { name: "Move Spice Drawer up" })).click();
  await settle();
  await visible(page.getByRole("button", { name: "Rename Spice Drawer" })).click();
  await page.getByRole("dialog").getByRole("textbox").fill("Spice Rack");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await settle();
  const sections = () => page.locator("ol:visible > li p.font-medium").allTextContents();
  assert.deepEqual(await sections(), ["Fridge", "Back Fridge", "Freezer", "Spice Rack", "Pantry"]);
  await visible(page.getByRole("button", { name: "Delete Fridge" })).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete section" }).click();
  await visible(page.getByText(/still has 3 items/)).waitFor();
  await page.waitForTimeout(500);
  await visible(page.getByRole("button", { name: "Delete Spice Rack" })).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete section" }).click();
  await settle();
  assert.deepEqual(await sections(), ["Fridge", "Back Fridge", "Freezer", "Pantry"]);
  step("add, move, rename and delete sections; non-empty sections are protected");

  await open("/manage/stores");
  await visible(page.getByRole("link", { name: "Aisle order" })).first().click();
  await page.waitForURL(/stores\/\d+/);
  await settle();
  for (let i = 0; i < 8; i++) {
    await visible(page.getByRole("button", { name: "Move Condiments & Sauces up" })).click();
    await page.waitForTimeout(150);
  }
  await settle();
  await open("/shop");
  await visible(page.getByRole("link", { name: /^Publix/ })).click();
  await settle();
  assert.equal((await groups())[0], "Condiments & Sauces");
  step("changing a store's aisle order reorders its shopping list");

  await browser.close();
  if (problems.length > 0) {
    console.error("\nBrowser console problems:\n" + problems.join("\n"));
    process.exit(1);
  }
  console.log("\nAll smoke checks passed with a clean browser console.");
})().catch((error) => {
  console.error("\nFAILED:", error.message ?? error);
  process.exit(1);
});
