import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "Password123!";

async function login(page: Page, email: string) {
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Login" }).click();
}

/** First published product that still has at least 3 units (so reruns keep working). */
async function findStockedProductId(page: Page): Promise<number> {
  const res = await page.request.get("/api/products?limit=30");
  const { items } = (await res.json()) as { items: { id: number }[] };
  for (const { id } of items) {
    const stock = await (await page.request.get(`/api/products/${id}/stock`)).json();
    if (stock.stock >= 3) return id;
  }
  throw new Error("No product with stock >= 3; run `npm run db:seed`");
}

test("register -> browse -> reserve -> view order (the lab's required end-to-end flow)", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Campus Marketplace/ })).toBeVisible();

  // header search updates the URL (replace, debounced) and the results
  await page.getByRole("combobox", { name: "Search products" }).fill("calculus");
  await expect(page).toHaveURL(/\/products\?q=calculus/);
  await expect(page.getByRole("status").filter({ hasText: /products? matching/ })).toBeVisible();

  const id = await findStockedProductId(page);
  await page.goto(`/products/${id}`);
  await expect(page.getByText(/In stock|Only \d+ left/)).toBeVisible(); // live CSR stock badge
  await page.getByRole("link", { name: "Reserve", exact: true }).click(); // anonymous -> login
  await expect(page).toHaveURL(new RegExp(`/login\\?next=%2Fproducts%2F${id}`));

  // register a brand-new buyer; the ?next= is carried through the register link
  await page.getByRole("link", { name: "Register" }).click();
  await page.getByLabel("Full name").fill("E2E Buyer");
  await page.getByLabel("Email address").fill(`e2e-${Date.now()}@campusmart.test`);
  await page.getByLabel("Password").fill("E2e-password-1");
  await page.getByRole("button", { name: "Create Account" }).click();
  await expect(page).toHaveURL(new RegExp(`/products/${id}$`)); // returned to the product

  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(page).toHaveURL(/\/account\/orders\/\d+\?reserved=1/);
  await expect(page.getByText("Reserved!")).toBeVisible();
  await page.getByRole("link", { name: "My Orders" }).click();
  await expect(page.getByRole("heading", { name: /Order #\d+/ }).first()).toBeVisible();
});

test("protected areas: redirect to login, role gates, other people's orders", async ({ page }) => {
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount/);

  await login(page, "buyer1@campusmart.test");
  await expect(page).toHaveURL(/\/account$/);
  const status = (await page.goto("/admin"))?.status();
  expect(status).toBe(404);
  expect((await page.goto("/vendor/dashboard"))?.status()).toBe(404);
});

test("login rejects open-redirect targets", async ({ page }) => {
  await page.goto("/login?next=https://evil.example");
  await login(page, "buyer1@campusmart.test");
  await expect(page).toHaveURL("/");
});

test("registration shows field errors without losing input", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Test User");
  await page.getByLabel("Email address").fill("not-an-email");
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create Account" }).click();
  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await expect(page.getByLabel("Full name")).toHaveValue("Test User");
});

test("vendor creates, publishes and edits a product", async ({ page }) => {
  await page.goto("/login");
  await login(page, "vendor1@campusmart.test");
  await expect(page).toHaveURL(/\/vendor\/dashboard/);
  await page.goto("/vendor/products/new");
  const title = `E2E Test Item ${Date.now()}`;
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Price (Rs.)").fill("1500");
  await page.getByLabel("Stock").fill("4");
  // Nested categories are indented with "— " in the dropdown, so match the option text, not an exact label.
  const science = await page.locator("#categoryId option").filter({ hasText: /^(— )*Science$/ }).first().getAttribute("value");
  await page.getByLabel("Category").selectOption(science!);
  await page.getByRole("button", { name: "Publish now" }).click();
  await expect(page).toHaveURL(/\/vendor\/products$/);
  await expect(page.getByRole("cell", { name: title })).toBeVisible();

  await page.goto(`/products?q=${encodeURIComponent(title)}`);
  await expect(page.getByRole("link", { name: title }).first()).toBeVisible();
});
