import { expect, test } from "@playwright/test";
import { ok, setup, signIn, SUPER_ADMIN, type MockApi } from "./mockApi";

const DRIVER = { party_type: "driver", id: "22222222-2222-4222-8222-222222222222", name: "Ravi Driver", phone_number: "+919000000001", code: "T2D0042", status: "active" };

const summary = (over: Record<string, unknown> = {}) => ({
  callbacks_due: 1,
  callbacks_open: 2,
  callbacks_mine: 1,
  callbacks_unassigned: 1,
  oldest_due_at: new Date(Date.now() - 45 * 60_000).toISOString(),
  calls_today: 3,
  resolved_today: 2,
  missed_today: 1,
  avg_duration_7d: 185,
  needs_result: 0,
  ...over,
});

const callback = {
  id: "33333333-3333-4333-8333-333333333333",
  party_type: "driver",
  driver_id: DRIVER.id,
  user_id: null,
  phone_number: DRIVER.phone_number,
  caller_name: null,
  driver_name: DRIVER.name,
  t2driver: DRIVER.code,
  reason: "payment",
  notes: "Refund not received",
  priority: "high",
  due_at: new Date(Date.now() - 45 * 60_000).toISOString(),
  status: "pending",
  attempts: 1,
  last_attempt_at: new Date(Date.now() - 3 * 3600_000).toISOString(),
  assigned_to: SUPER_ADMIN.id,
  assigned_name: SUPER_ADMIN.name,
  created_by_name: SUPER_ADMIN.name,
  completed_at: null,
  completed_by_name: null,
  cancel_reason: null,
  created_at: new Date().toISOString(),
};

test.describe("Call desk", () => {
  let api: MockApi;
  test.beforeEach(async ({ page }) => {
    api = await setup(page);
    await signIn(page, api);
    api.on("GET", /^\/api\/call-management\/summary$/, ok(summary()));
    api.on("GET", /^\/api\/call-management\/callbacks$/, ok([callback]));
    api.on("GET", /^\/api\/call-management\/provider$/, ok({ provider: "exotel", configured: false, callerId: null, statusUpdates: false, inboundReady: false, myPhone: null }));
    api.on("GET", /^\/api\/support-management\/inbox\/agents$/, ok([{ id: SUPER_ADMIN.id, name: SUPER_ADMIN.name, role: "super_admin", open_count: 0 }]));
    api.on("GET", /^\/api\/call-management\/lookup$/, ok([DRIVER]));
    api.on("GET", /^\/api\/call-management\/people\/driver\/[\w-]+$/, ok({ calls: [], openCallbacks: [] }));
    api.on("POST", /^\/api\/call-management\/calls$/, ok({ call: { id: "c1" }, callbackIds: ["cb-new"] }));
  });

  test("shows the queue with the overdue callback and the Exotel-off fallback", async ({ page }) => {
    await page.goto("/support-calls");
    await expect(page.getByRole("heading", { name: "Calls" })).toBeVisible();
    await expect(page.getByText("Exotel off")).toBeVisible();
    await expect(page.getByText("Ravi Driver")).toBeVisible();
    await expect(page.getByText("45m overdue", { exact: true })).toBeVisible();
    // Without Exotel the Call button is a tel: link.
    await expect(page.locator('a[href="tel:+919000000001"]').first()).toBeVisible();
  });

  test("log an incoming call and book a callback", async ({ page }) => {
    await page.goto("/support-calls");
    await page.getByRole("button", { name: "Log a call" }).click();

    const drawer = page.getByRole("dialog");
    await expect(drawer.getByRole("heading", { name: "Log a call" })).toBeVisible();
    await expect(drawer.getByRole("button", { name: "Save call" })).toBeDisabled();

    await drawer.getByRole("combobox").first().click();
    await page.keyboard.type("Ravi");
    await page.locator(".ant-select-item-option").filter({ hasText: "Ravi Driver" }).click();
    await expect(drawer.getByText(/Driver · T2D0042 · \+919000000001/)).toBeVisible();

    // Second item in REASONS; antd's virtual list fights pointer scrolling, so use the keyboard.
    await drawer.locator(".ant-select").filter({ hasText: "What was it about?" }).click();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(drawer.locator(".ant-select").filter({ hasText: "Payment or fare" })).toBeVisible();
    await drawer.getByRole("button", { name: /Needs follow-up/ }).click();
    await drawer.getByPlaceholder("e.g. 4").fill("3");
    await drawer.getByPlaceholder(/Fare charged twice/).fill("Charged twice for one trip");

    // Follow-up suggests a callback, on by default.
    await expect(drawer.getByRole("switch")).toBeChecked();
    await drawer.getByRole("button", { name: "Tomorrow 10 AM" }).click();

    await drawer.getByRole("button", { name: "Save call" }).click();
    await expect.poll(() => api.calls("POST", /\/calls$/).length).toBe(1);
    const body = api.calls("POST", /\/calls$/)[0].body as Record<string, unknown> & { schedule: { due_at: string } };
    expect(body).toMatchObject({
      direction: "inbound",
      party_type: "driver",
      driver_id: DRIVER.id,
      phone_number: DRIVER.phone_number,
      reason: "payment",
      outcome: "follow_up",
      duration_seconds: 180,
      notes: "Charged twice for one trip",
      callback_id: null,
    });
    const due = new Date(body.schedule.due_at);
    expect(due.getHours()).toBe(10);
    expect(due.getDate()).toBe(new Date(Date.now() + 86_400_000).getDate());
  });

  test("log the result of a callback closes it", async ({ page }) => {
    await page.goto("/support-calls");
    await page.getByRole("button", { name: "Log result" }).first().click();
    const drawer = page.getByRole("dialog");
    await expect(drawer.getByRole("heading", { name: "Log callback result" })).toBeVisible();
    await expect(drawer.getByText("Attempt 2")).toBeVisible();
    await drawer.getByRole("button", { name: /Sorted/ }).click();
    await expect(drawer.getByText("The callback is closed when you save.")).toBeVisible();
    await drawer.getByRole("button", { name: "Save call" }).click();
    await expect.poll(() => api.calls("POST", /\/calls$/).length).toBe(1);
    expect(api.calls("POST", /\/calls$/)[0].body).toMatchObject({ direction: "outbound", outcome: "resolved", callback_id: callback.id, schedule: null });
  });
});
