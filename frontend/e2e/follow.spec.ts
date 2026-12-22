import { expect, test, type Page } from "@playwright/test";
import { join } from "node:path";

const REPO = join(process.env.STUDIO_E2E_TMP!, "calc");

// Below 1100 px the inspector sits under the thread. New thread items used to scroll the whole
// page back to the end of the thread, so reading the inspector during a live run was impossible.
test.use({ viewport: { width: 900, height: 800 } });

async function startRun(page: Page, goal: string): Promise<string> {
  await page.goto("/");
  await page.getByRole("radio", { name: "Nové zadání" }).click();
  await page.getByLabel("Zadání", { exact: true }).fill(goal);
  await page.locator(".repo-field input").fill(REPO);
  await page.getByRole("button", { name: "Spustit" }).click();
  await expect(page).toHaveURL(/#\/run\//);
  const runId = decodeURIComponent(page.url().split("#/run/")[1]);
  await expect(page.getByRole("button", { name: "Schválit a plánovat" })).toBeVisible({ timeout: 90_000 });
  return runId;
}

async function reply(page: Page, runId: string) {
  const status = await page.evaluate(async (id) => {
    const r = await fetch(`/api/runs/${encodeURIComponent(id)}/reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Studio": "1" },
      body: JSON.stringify({ text: "Ještě přidej test na prázdný seznam." }),
    });
    return r.status;
  }, runId);
  expect(status).toBe(200);
}

test("a live thread does not drag the inspector out of view", async ({ page }) => {
  const runId = await startRun(page, "Sledování: přidej median()");

  await page.getByRole("button", { name: "Podrobnosti", exact: true }).click();
  const tabs = page.getByRole("tablist").first();
  await expect(tabs).toBeInViewport({ ratio: 1 });
  const before = page.locator(".thread-body > *");
  const itemsBefore = await before.count();

  // A new thread item arrives while the reader looks at the inspector.
  await reply(page, runId);
  await expect.poll(() => before.count(), { timeout: 30_000 }).toBeGreaterThan(itemsBefore);

  await expect(tabs).toBeInViewport({ ratio: 1 });
});

test("a thread read to the end keeps following after a small resize", async ({ page }) => {
  const runId = await startRun(page, "Sledování po změně okna");
  const items = page.locator(".thread-body > :not(:empty)");
  const count = await items.count();
  // The reader is at the end: the empty end marker sits on the bottom edge of the view.
  await page.locator(".thread-body > :empty").last().evaluate((m) => m.scrollIntoView({ block: "end" }));

  // A slightly shorter window leaves the end a few pixels below the fold.
  await page.setViewportSize({ width: 900, height: 760 });
  await reply(page, runId);
  await expect.poll(() => items.count(), { timeout: 30_000 }).toBeGreaterThan(count);
  await expect(items.last()).toBeInViewport();
});

test("a scrolling log inside the thread does not stop the thread from following", async ({ page }) => {
  const runId = await startRun(page, "Sledování s logem uvnitř");
  const items = page.locator(".thread-body > :not(:empty)");
  const count = await items.count();
  await page.locator(".thread-body > :empty").last().evaluate((m) => m.scrollIntoView({ block: "end" }));

  // An agent log opens in the last item: the thread grows below the fold and the log scrolls itself.
  await items.last().evaluate(async (item) => {
    const log = document.createElement("div");
    log.style.cssText = "height: 350px; overflow-y: auto";
    log.innerHTML = '<div style="height: 2000px"></div>';
    item.append(log);
    const scrolled = new Promise((done) => log.addEventListener("scroll", done, { once: true }));
    log.scrollTop = 500;
    await scrolled;
  });
  await reply(page, runId);
  await expect.poll(() => items.count(), { timeout: 30_000 }).toBeGreaterThan(count);
  await expect(items.last()).toBeInViewport();
});
