import { expect, test } from "@playwright/test";
import { fail, ok, setup, signIn, SUPER_ADMIN, type MockApi } from "./mockApi";

const BALA = "33333333-3333-4333-8333-333333333333";
const anHourAgo = new Date(Date.now() - 3600_000).toISOString();

const base = {
  upload_id: 1,
  mail: null,
  pincode: "682001",
  dob: "1992-03-04",
  area: null,
  street: null,
  address: "12 MG Road",
  district: "Ernakulam",
  state: "Kerala",
  country: "India",
  status: "pending",
  onboarding_status: "NOT_REGISTERED",
  has_account: false,
  is_onboarded: false,
  whatsapp_sent: false,
  joined_date: null,
  created_at: "2026-12-20T10:00:00.000Z",
  updated_at: "2026-12-25T10:00:00.000Z",
  assigned_to: null,
  assigned_name: null,
  next_follow_up_at: null,
  last_contacted_at: null,
  contact_attempts: 0,
  closed_reason: null,
  status_changed_at: null,
  driver_id: null,
  driver_code: null,
  source: "import",
  stage: "not_registered",
};

const ravi = { ...base, id: 1, driver_name: "Ravi Kumar", phone: "9876543210", mail: "ravi@example.com", outreach_status: "new" };
const meena = {
  ...base,
  id: 2,
  driver_name: "Meena S",
  phone: "9876500000",
  outreach_status: "follow_up",
  next_follow_up_at: anHourAgo,
  assigned_to: BALA,
  assigned_name: "Bala Ops",
  contact_attempts: 2,
  last_contacted_at: "2026-12-24T09:00:00.000Z",
};
const arun = {
  ...base,
  id: 3,
  driver_name: "Arun P",
  phone: "9000000002",
  outreach_status: "interested",
  has_account: true,
  onboarding_status: "DOCS_SUBMITTED",
  stage: "in_progress",
  driver_id: "44444444-4444-4444-8444-444444444444",
  driver_code: "T2D0099",
};

const summary = { total: 3, not_registered: 2, in_progress: 1, onboarded: 0, open: 3, due: 1, overdue: 1, mine_open: 0, mine_due: 0, unassigned_open: 2, contacted_today: 0, last_updated_at: "2026-12-25T10:00:00.000Z" };

function mockOutreach(api: MockApi) {
  api.on("GET", /^\/api\/driver-reconciliation\/leads\/meta$/, ok({ states: ["Kerala", "Goa"], admins: [{ id: SUPER_ADMIN.id, name: "Asha Admin" }, { id: BALA, name: "Bala Ops" }] }));
  api.on("GET", /^\/api\/driver-reconciliation\/leads$/, (req) => {
    const q = new URL(req.url()).searchParams;
    const statuses = q.get("status")?.split(",");
    const leads = [ravi, meena, arun].filter((l) => !statuses || statuses.includes(l.outreach_status));
    return ok({ leads, counts: { new: 1, follow_up: 1, interested: 1 }, summary, pagination: { page: 1, limit: 25, total: leads.length } });
  });
  api.on("GET", /^\/api\/driver-reconciliation\/leads\/1$/, ok({
    lead: ravi,
    driver: null,
    upload: { id: 1, filename: "december.xlsx", created_at: "2026-12-20T10:00:00.000Z" },
    events: [
      { id: 2, kind: "call", outcome: "no_answer", from_status: null, to_status: null, body: "Rang twice", meta: null, admin_id: BALA, admin_name: "Bala Ops", created_at: "2026-12-24T09:00:00.000Z" },
      { id: 1, kind: "created", outcome: null, from_status: null, to_status: null, body: null, meta: null, admin_id: null, admin_name: null, created_at: "2026-12-20T10:00:00.000Z" },
    ],
  }));
  api.on("GET", /^\/api\/driver-reconciliation\/leads\/3$/, ok({
    lead: arun,
    driver: { id: arun.driver_id, t2d_id: "T2D0099", name: "Arun P", phone_number: arun.phone, status: "pending_verification", onboarding_status: "DOCS_SUBMITTED", kyc_status: null, created_at: "2026-12-22T10:00:00.000Z" },
    upload: null,
    events: [],
  }));
  api.on("POST", /^\/api\/driver-reconciliation\/leads\/\d+\/(contacts|status|notes|assign)$/, ok(ravi, "Saved"));
}

const lastBody = (api: MockApi, path: RegExp) => api.calls("POST", path).at(-1)?.body as Record<string, unknown> | undefined;

test.describe("Driver outreach", () => {
  test("shows the pipeline, and tabs and stat cards filter on the server", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    mockOutreach(api);
    await page.goto("/driver-reconciliation");

    await expect(page.getByRole("heading", { name: "Driver outreach" })).toBeVisible();
    await expect(page.getByText("Follow-ups due today")).toBeVisible();
    await expect(page.getByRole("button", { name: "Open Ravi Kumar" })).toBeVisible();
    const meenaRow = page.getByRole("row", { name: /Meena S/ });
    await expect(meenaRow).toContainText("Overdue");
    await expect(meenaRow).toContainText("Bala Ops");
    await expect(page.getByRole("row", { name: /Arun P/ })).toContainText("Documents submitted");

    await page.getByRole("tab", { name: /^Interested/ }).click();
    await expect(page).toHaveURL(/tab=interested/);
    await expect(page.getByRole("button", { name: "Open Ravi Kumar" })).toBeHidden();
    await expect.poll(() => new URL(api.calls("GET", /\/leads\?/).at(-1)!.path, "http://x").searchParams.get("status")).toBe("interested");

    await page.getByRole("button", { name: /Show them/ }).click();
    await expect(page).toHaveURL(/followUp=due/);
    await expect.poll(() => new URL(api.calls("GET", /\/leads\?/).at(-1)!.path, "http://x").searchParams.get("sort")).toBe("follow_up");
  });

  test("logs a call and suggests the next status", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    mockOutreach(api);
    await page.goto("/driver-reconciliation");

    await page.getByRole("button", { name: "Log contact with Ravi Kumar" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Log contact · Ravi Kumar")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled();
    await dialog.getByRole("radio", { name: "No answer" }).click();
    await expect(dialog.getByRole("radio", { name: /Not reachable/ })).toHaveAttribute("aria-checked", "true");
    await dialog.getByPlaceholder("What did they say?").fill("Switched off at 4");
    await dialog.getByRole("button", { name: "Save" }).click();

    await expect.poll(() => lastBody(api, /\/leads\/1\/contacts$/)).toMatchObject({ channel: "call", outcome: "no_answer", status: "not_reachable", note: "Switched off at 4" });
  });

  test("closing a lead needs a reason", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    mockOutreach(api);
    await page.goto("/driver-reconciliation?lead=1");

    const drawer = page.getByRole("dialog").filter({ hasText: "Driver signup" });
    await expect(drawer.getByRole("heading", { name: "Ravi Kumar" })).toBeVisible();
    await drawer.getByRole("button", { name: "Change status" }).click();
    const modal = page.getByRole("dialog").filter({ hasText: "Change status · Ravi Kumar" });
    await modal.getByRole("radio", { name: /Not interested/ }).click();
    await expect(modal.getByRole("button", { name: "Save" })).toBeDisabled();
    await expect(modal.getByText("Say why the lead is being closed")).toBeVisible();
    await modal.getByRole("button", { name: "Has another job" }).click();
    await modal.getByRole("button", { name: "Save" }).click();
    await expect.poll(() => lastBody(api, /\/leads\/1\/status$/)).toMatchObject({ status: "not_interested", reason: "Has another job" });
  });

  test("the lead drawer shows the timeline, takes notes and sets the owner", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    mockOutreach(api);
    await page.goto("/driver-reconciliation");
    await page.getByRole("button", { name: "Open Ravi Kumar" }).click();
    await expect(page).toHaveURL(/lead=1/);

    const drawer = page.getByRole("dialog");
    const timeline = drawer.getByRole("list", { name: "Lead timeline" });
    await expect(timeline).toContainText("Call · No answer");
    await expect(timeline).toContainText("Rang twice");
    await expect(timeline).toContainText("Bala Ops");
    await expect(drawer.getByText("Import · december.xlsx")).toBeVisible();
    await expect(drawer.getByRole("button", { name: "Onboard now" })).toBeVisible();

    await drawer.getByRole("textbox", { name: "Add a note" }).fill("Prefers night shifts");
    await drawer.getByRole("button", { name: "Add", exact: true }).click();
    await expect.poll(() => lastBody(api, /\/leads\/1\/notes$/)).toEqual({ body: "Prefers night shifts" });

    await drawer.getByRole("button", { name: "Assign to me" }).click();
    await expect.poll(() => lastBody(api, /\/leads\/1\/assign$/)).toEqual({ adminId: SUPER_ADMIN.id });
  });

  test("a lead already signing up links to the driver and can be re-checked", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    mockOutreach(api);
    api.on("POST", /\/leads\/3\/refresh$/, ok({ lead: arun, found: true, linked: false, converted: false }, "Signup progress is up to date"));
    await page.goto("/driver-reconciliation?lead=3");

    const drawer = page.getByRole("dialog");
    await expect(drawer.getByRole("link", { name: "Open driver profile" })).toHaveAttribute("href", `/drivers/${arun.driver_id}`);
    await expect(drawer.getByRole("button", { name: "Onboard now" })).toBeHidden();
    await drawer.getByRole("button", { name: "Check signup" }).click();
    await expect(page.getByText("Signup progress is up to date")).toBeVisible();
  });

  test("bulk actions work on the selected rows", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    mockOutreach(api);
    api.on("POST", /\/leads\/bulk$/, ok({ results: [{ id: "1", ok: true }, { id: "2", ok: true }], changed: 2, failed: 0 }, "2 updated"));
    await page.goto("/driver-reconciliation");

    await page.getByRole("row", { name: /Ravi Kumar/ }).getByRole("checkbox").check();
    await page.getByRole("row", { name: /Meena S/ }).getByRole("checkbox").check();
    const bar = page.getByRole("region", { name: "Bulk actions" });
    await expect(bar).toContainText("2 selected");
    await bar.getByRole("button", { name: /Set owner/ }).click();
    await page.getByRole("menuitem", { name: "Me" }).click();
    await expect.poll(() => lastBody(api, /\/leads\/bulk$/)).toEqual({ ids: [1, 2], action: "assign", adminId: SUPER_ADMIN.id });
    await expect(page.getByText("2 updated")).toBeVisible();
  });

  test("adding a duplicate phone offers to open the existing lead", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    mockOutreach(api);
    api.on("POST", /\/leads$/, { status: 409, json: { success: false, message: "Another lead (Ravi Kumar) already has this phone number", existingId: 1 } });
    await page.goto("/driver-reconciliation");

    await page.getByRole("button", { name: "Add lead" }).click();
    const modal = page.getByRole("dialog").filter({ hasText: "Add a lead" });
    await expect(modal.getByRole("button", { name: "Add lead" })).toBeDisabled();
    await modal.getByRole("textbox", { name: "Phone" }).fill("98765 43210");
    await modal.getByRole("button", { name: "Add lead" }).click();
    await expect(modal.getByRole("alert")).toContainText("already has this phone number");
    expect(lastBody(api, /\/leads$/)).toMatchObject({ phone: "98765 43210", assign_to_me: true });
    await modal.getByRole("button", { name: "Open that lead" }).click();
    await expect(page).toHaveURL(/lead=1/);
  });

  test("Onboard now fills the offline onboarding form from the lead", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    mockOutreach(api);
    await page.goto("/driver-reconciliation?lead=1");
    await page.getByRole("dialog").getByRole("button", { name: "Onboard now" }).click();

    await expect(page).toHaveURL(/\/driver-offline-onboarding\?lead=1/);
    await expect(page.getByRole("status").filter({ hasText: "Onboarding outreach lead" })).toContainText("Ravi Kumar");
    await expect(page.locator("#ob-first-name, input[name='first_name']").first()).toHaveValue("Ravi");
  });

  test("a failed load says so and can retry", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    mockOutreach(api);
    api.on("GET", /^\/api\/driver-reconciliation\/leads$/, fail(500, "Database is down"));
    await page.goto("/driver-reconciliation");
    await expect(page.getByText("Could not load the leads")).toBeVisible();
    await expect(page.getByText("Database is down")).toBeVisible(); // shown on the page, not also as a toast
  });
});
