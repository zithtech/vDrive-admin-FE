import { expect, test } from "@playwright/test";
import { fail, ok, setup, typeCode } from "./mockApi";

test.describe("Sign in", () => {
  test("asks for email and password, and Forgot password carries the email over", async ({ page }) => {
    await setup(page);
    await page.goto("/login");

    await page.getByRole("button", { name: "Login" }).click();
    await expect(page.getByText("Enter the email you sign in with")).toBeVisible();
    await expect(page.getByText("Password is required")).toBeVisible();

    await page.getByLabel("Email").fill("asha@t2drive.test");
    await page.getByRole("button", { name: "Forgot password?" }).click();
    await expect(page).toHaveURL(/\/reset-password\?email=asha%40t2drive\.test/);
    await expect(page.getByLabel("Email")).toHaveValue("asha@t2drive.test");
  });

  // A wrong password returns 401: it must not be treated as an expired session.
  test("shows the server's message when sign-in fails", async ({ page }) => {
    const api = await setup(page);
    api.on("POST", /^\/api\/auth\/signin$/i, fail(401, "Invalid credentials"));
    await page.goto("/login");
    await page.getByLabel("Email").fill("asha@t2drive.test");
    await page.locator("#admin-password-input").fill("Wrong#123");
    await page.getByRole("button", { name: "Login" }).click();
    await expect(page.getByText("Invalid credentials")).toBeVisible();
    expect(api.calls("POST", /refresh-token/)).toHaveLength(0);
  });
});

test.describe("Reset password", () => {
  test("email → code → new password → done", async ({ page }) => {
    const api = await setup(page);
    api.on("POST", /^\/api\/auth\/forgot-password$/, ok());
    api.on("POST", /^\/api\/auth\/verify-reset-code$/, (_req, body) =>
      (body as { otp: string }).otp === "123456" ? ok() : fail(400, "That code is not right. 4 tries left.")
    );
    api.on("POST", /^\/api\/auth\/reset-password$/, ok());

    await page.goto("/reset-password");
    await page.getByRole("button", { name: "Send code" }).click();
    await expect(page.getByText("Enter the email you sign in with")).toBeVisible();

    await page.getByLabel("Email").fill("asha@t2drive.test");
    await page.getByRole("button", { name: "Send code" }).click();
    await expect(page.getByText(/as••@t2drive\.test/)).toBeVisible();
    await expect.poll(() => api.calls("POST", /forgot-password/).length).toBe(1);
    expect(api.calls("POST", /forgot-password/)[0].body).toEqual({ email: "asha@t2drive.test" });

    // Resend waits a minute.
    await expect(page.getByRole("button", { name: /Resend in \d+s/ })).toBeDisabled();

    // Wrong code: error, boxes cleared, can try again.
    await typeCode(page, "000000");
    await expect(page.getByText("That code is not right. 4 tries left.")).toBeVisible();
    await typeCode(page, "123456");

    // New password: save stays off until every rule is met and both fields match.
    const save = page.getByRole("button", { name: "Save new password" });
    await expect(save).toBeVisible();
    await page.getByLabel("New password").fill("weak");
    await expect(page.getByText("Too weak")).toBeVisible();
    await expect(save).toBeDisabled();
    await page.getByLabel("New password").fill("Better#2026");
    await page.getByLabel("Type it again").fill("Better#2025");
    await expect(page.getByText("Doesn't match yet")).toBeVisible();
    await expect(save).toBeDisabled();
    await page.getByLabel("Type it again").fill("Better#2026");
    await save.click();

    await expect(page.getByRole("heading", { name: "Password changed" })).toBeVisible();
    expect(api.calls("POST", /reset-password/)[0].body).toEqual({ email: "asha@t2drive.test", otp: "123456", newPassword: "Better#2026" });

    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/login\?email=asha%40t2drive\.test/);
    await expect(page.getByLabel("Email")).toHaveValue("asha@t2drive.test");
  });

  test("too many wrong codes asks for a new code", async ({ page }) => {
    const api = await setup(page);
    api.on("POST", /^\/api\/auth\/forgot-password$/, ok());
    api.on("POST", /^\/api\/auth\/verify-reset-code$/, fail(429, "Too many wrong codes (5). Request a new code.", "RESET_LOCKED"));

    await page.goto("/reset-password?email=asha%40t2drive.test");
    await page.getByRole("button", { name: "Send code" }).click();
    await typeCode(page, "999999");
    await expect(page.getByText("Too many wrong codes (5). Request a new code.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Send a new code in \d+s/ })).toBeDisabled();
  });
});
