import { expect, test } from "@playwright/test";
import { ok, setup, signIn, SUPER_ADMIN } from "./mockApi";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test.describe("Brand loader", () => {
  test("shows the animated logo from sign-in until the dashboard is ready", async ({ page }) => {
    const api = await setup(page);
    api.on("POST", /^\/api\/auth\/signin$/i, async () => {
      await wait(400);
      return ok({ accessToken: "e2e-token" });
    });
    api.on("GET", /^\/api\/auth\/me$/, async () => {
      await wait(400);
      return ok(SUPER_ADMIN);
    });

    await page.goto("/login");
    await page.getByLabel("Email").fill("asha@t2drive.test");
    await page.locator("#admin-password-input").fill("Secret#1");
    await page.getByRole("button", { name: "Login" }).click();

    const loader = page.getByRole("status").filter({ hasText: "Signing you in…" });
    await expect(loader).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    // It fades out once the profile has loaded, and the app is usable.
    await expect(page.getByRole("status").filter({ hasText: /Signing you in|workspace/ })).toHaveCount(0, { timeout: 5000 });
    await expect(page.getByRole("link", { name: "Dashboard" })).toBeVisible();
  });

  test("reopening the app with a saved session says the workspace is loading", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    api.on("GET", /^\/api\/auth\/me$/, async () => {
      await wait(500);
      return ok(SUPER_ADMIN);
    });
    await page.goto("/settings");
    await expect(page.getByRole("status").filter({ hasText: "Getting your workspace ready…" })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "workspace" })).toHaveCount(0, { timeout: 5000 });
    await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
  });

  test("stays still for people who turn off animations", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const api = await setup(page);
    await signIn(page, api);
    api.on("GET", /^\/api\/auth\/me$/, async () => {
      await wait(800);
      return ok(SUPER_ADMIN);
    });
    await page.goto("/settings");
    const shine = page.locator(".bl-shine");
    await expect(shine).toBeAttached();
    expect(await shine.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });
});
