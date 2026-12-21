import { expect, test } from "@playwright/test";

test("mobile: filters collapse behind a toggle and the page does not scroll sideways", async ({ page, isMobile }) => {
  // The toggle only exists on narrow screens; on desktop the filters are always visible.
  test.skip(!isMobile, "mobile-only layout");
  await page.goto("/products");
  const toggle = page.getByRole("button", { name: /Filters & sort/ });
  await expect(toggle).toBeVisible();
  await expect(page.getByLabel("Min price (Rs.)")).toBeHidden();
  await toggle.click();
  await expect(page.getByLabel("Min price (Rs.)")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("keyboard: skip link is the first focusable element", async ({ page }) => {
  await page.goto("/");
  // Wait until hydration has finished, otherwise the first Tab can be swallowed while React attaches.
  await page.waitForLoadState("networkidle");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
});
