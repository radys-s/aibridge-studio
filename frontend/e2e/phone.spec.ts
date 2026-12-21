import { expect, test } from "@playwright/test";
import { join } from "node:path";

const REPO = join(process.env.STUDIO_E2E_TMP!, "calc");

test.use({ viewport: { width: 360, height: 740 } });

test("phone: the task list shows tasks and Podrobnosti brings the details into view", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Nové zadání" }).click();
  await page.getByLabel("Zadání", { exact: true }).fill("Telefon: přidej median()");
  await page.locator(".repo-field input").fill(REPO);
  await page.getByRole("button", { name: "Spustit" }).click();
  await expect(page).toHaveURL(/#\/run\//);
  // Wait until the run settles (the draft waits for approval, or the run is done): until then
  // each new thread item scrolls the page to the end and would move what this test looks at.
  await expect(
    page.getByRole("button", { name: /^(Schválit a plánovat|Použít do repozitáře|Zkusit fázi znovu)$/ }).first(),
  ).toBeVisible({ timeout: 90_000 });

  // The run is listed under Úkoly and can be tapped: not squeezed under the sidebar footer.
  const item = page.locator(".run-item.selected");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole("button", { name: /^Úkoly/ }).click();
  await expect(item).toBeInViewport({ ratio: 1 });
  const box = (await item.boundingBox())!;
  const foot = (await page.locator(".sidebar-foot").boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(foot.y);

  // Picking a task folds the list away again; focus stays on a visible control.
  await item.focus();
  await page.keyboard.press("Enter");
  await expect(item).toBeHidden();
  await expect(page.getByRole("button", { name: /^Úkoly/ })).toBeFocused();

  // Below 1100 px the inspector sits under the thread; opening it must bring it into view.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole("button", { name: "Podrobnosti", exact: true }).click();
  await expect(page.getByRole("tablist").first()).toBeInViewport({ ratio: 1 });
});

test.describe("390 px phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the composer starts on the first screen even with tasks listed", async ({ page }) => {
    // The first test left at least one task in the list.
    await page.goto("/#/new");
    await expect(page.getByRole("button", { name: /^Úkoly/ })).toBeVisible();
    await expect(page.getByLabel("Hledat úkoly")).toBeHidden();
    await page.getByRole("radio", { name: "Nové zadání" }).click();
    await expect(page.getByRole("button", { name: "Spustit" })).toBeInViewport({ ratio: 1 });
    const side = (await page.locator(".sidebar").boundingBox())!;
    expect(side.height).toBeLessThan(80);
  });
});
