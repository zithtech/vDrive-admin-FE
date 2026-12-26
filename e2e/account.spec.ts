import { expect, test } from "@playwright/test";
import { fail, ok, setup, signIn, SUPER_ADMIN, typeCode } from "./mockApi";

test.describe("Profile", () => {
  test("edit name and phone", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    api.on("POST", /^\/api\/auth\/update-profile$/, ok());

    await page.goto("/profile");
    await expect(page.getByRole("heading", { name: "My profile" })).toBeVisible();
    await expect(page.getByText("Admin since 15 Jan 2026")).toBeVisible();
    await expect(page.getByText("Everything — super admins aren't limited by roles.")).toBeVisible();

    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByLabel("Phone").fill("12");
    await expect(page.getByText("Enter 10 digits, optionally with +91")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();

    await page.getByLabel("Full name").fill("Asha Kumar");
    await page.getByLabel("Phone").fill("+91 90000 11111");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect.poll(() => api.calls("POST", /update-profile/).length).toBe(1);
    expect(api.calls("POST", /update-profile/)[0].body).toEqual({ name: "Asha Kumar", contact: "+91 90000 11111" });
  });

  test("change password shows the server's error", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    api.on("POST", /^\/api\/auth\/change-password$/, fail(400, "Your current password is not right"));

    await page.goto("/profile");
    const submit = page.getByRole("button", { name: "Change password" });
    await page.getByLabel("Current password").fill("Old#1234");
    await page.getByLabel("New password").fill("New#12345");
    await expect(submit).toBeDisabled(); // confirm still empty
    await page.getByLabel("Type it again").fill("New#12345");
    await submit.click();
    await expect(page.getByText("Your current password is not right")).toBeVisible();
    expect(api.calls("POST", /change-password/)[0].body).toEqual({ oldPassword: "Old#1234", newPassword: "New#12345" });
  });

  test("forgot current password: reset with an emailed code without signing out", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    api.on("POST", /^\/api\/auth\/forgot-password$/, ok());
    api.on("POST", /^\/api\/auth\/verify-reset-code$/, ok());
    api.on("POST", /^\/api\/auth\/reset-password$/, ok());

    await page.goto("/profile");
    await page.getByRole("button", { name: "Forgot it?" }).click();
    await page.getByRole("button", { name: "Email me a code" }).click();
    await expect.poll(() => api.calls("POST", /forgot-password/).length).toBe(1);
    expect(api.calls("POST", /forgot-password/)[0].body).toEqual({ email: SUPER_ADMIN.email });
    await typeCode(page, "654321");
    await expect(page.getByText("Code accepted. Choose your new password.")).toBeVisible();
    await page.getByLabel("New password").fill("Fresh#2026");
    await page.getByLabel("Type it again").fill("Fresh#2026");
    await page.getByRole("button", { name: "Save new password" }).click();
    await expect.poll(() => api.calls("POST", /reset-password/).length).toBe(1);
    expect(api.calls("POST", /reset-password/)[0].body).toEqual({ email: SUPER_ADMIN.email, otp: "654321", newPassword: "Fresh#2026" });
    await expect(page.getByLabel("Current password")).toBeVisible(); // back to the normal form, still signed in
  });
});

test.describe("Settings", () => {
  test("theme choice applies and survives a reload", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    await page.goto("/settings");

    await page.getByRole("radio", { name: /Dark/ }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByRole("radio", { name: /Light/ }).click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
  });

  test("alert switches are saved on this browser", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    await page.goto("/settings");

    const support = page.getByRole("switch", { name: "Support pop-ups" });
    await expect(support).toBeChecked();
    await support.click();
    await expect(support).not.toBeChecked();
    await page.reload();
    await expect(page.getByRole("switch", { name: "Support pop-ups" })).not.toBeChecked();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("vd_admin_prefs") || "{}").alertSupport)).toBe(false);
  });

  test("platform links follow permissions", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api, {
      ...SUPER_ADMIN,
      role: "admin",
      role_name: "support_agent",
      permissions: { support_tickets: { read: true, create: true, update: false, delete: false } },
    });
    // No dashboard permission: Settings and Profile must still open (they're about your own account).
    await page.goto("/settings");
    await expect(page.getByRole("button", { name: /Call desk/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Pricing & fare rules/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Admins & roles/ })).toHaveCount(0);
    await page.goto("/profile");
    await expect(page.getByRole("heading", { name: "My profile" })).toBeVisible();
    await expect(page.getByText("Support tickets")).toBeVisible();
    await expect(page.getByText("View & edit")).toBeVisible();
  });

  test("the page scrolls on a short window", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.goto("/settings");
    const scroller = page.locator(".vd-page");
    await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
    await scroller.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(page.getByRole("heading", { name: "Platform settings" })).toBeInViewport();
  });
});
