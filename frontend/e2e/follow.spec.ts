import { expect, test } from "@playwright/test";
import { join } from "node:path";

const REPO = join(process.env.STUDIO_E2E_TMP!, "calc");

// Below 1100 px the inspector sits under the thread. New thread items used to scroll the whole
// page back to the end of the thread, so reading the inspector during a live run was impossible.
test.use({ viewport: { width: 900, height: 800 } });

test("a live thread does not drag the inspector out of view", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Nové zadání" }).click();
  await page.getByLabel("Zadání", { exact: true }).fill("Sledování: přidej median()");
  await page.locator(".repo-field input").fill(REPO);
  await page.getByRole("button", { name: "Spustit" }).click();
  await expect(page).toHaveURL(/#\/run\//);
  const runId = decodeURIComponent(page.url().split("#/run/")[1]);
  const approve = page.getByRole("button", { name: "Schválit a plánovat" });
  await expect(approve).toBeVisible({ timeout: 90_000 });

  await page.getByRole("button", { name: "Podrobnosti", exact: true }).click();
  const tabs = page.getByRole("tablist").first();
  await expect(tabs).toBeInViewport({ ratio: 1 });
  const before = page.locator(".thread-body > *");
  const itemsBefore = await before.count();

  // A new thread item arrives while the reader looks at the inspector.
  const res = await page.evaluate(async (id) => {
    const r = await fetch(`/api/runs/${encodeURIComponent(id)}/reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Studio": "1" },
      body: JSON.stringify({ text: "Ještě přidej test na prázdný seznam." }),
    });
    return r.status;
  }, runId);
  expect(res).toBe(200);
  await expect.poll(() => before.count(), { timeout: 30_000 }).toBeGreaterThan(itemsBefore);

  await expect(tabs).toBeInViewport({ ratio: 1 });
});
