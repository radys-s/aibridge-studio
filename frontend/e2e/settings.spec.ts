import { expect, test } from "@playwright/test";

// F9: the settings say how to connect Refrakt even before it is set up.
test("Brána section explains Refrakt when it is not connected", async ({ page }) => {
  await page.goto("/#/settings");
  const card = page.locator("section.card", { has: page.getByRole("heading", { name: "Brána" }) });
  await expect(card).toBeVisible();
  await expect(card.locator("ul.gateways > li", { hasText: "Refrakt" })).toContainText("nepřipojený");

  await card.getByText("Jak připojit Refrakt").click();
  await expect(card.getByText("REFRAKT_GATEWAY_TOKEN")).toBeVisible();
  await expect(card.getByText("STUDIO_REFRAKT_URL")).toBeVisible();

  // A Refrakt model is not "ready" while Refrakt is not connected.
  const row = page.locator("table.models tr", { has: page.locator('td[title^="refrakt/"]') }).first();
  await expect(row).toContainText("Refrakt nepřipojený");
});
