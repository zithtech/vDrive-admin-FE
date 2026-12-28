import { expect, test } from "@playwright/test";
import { ok, setup, signIn, SUPER_ADMIN, type MockApi } from "./mockApi";

const DRIVER = "22222222-2222-4222-8222-222222222222";
const startOfToday = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
/** A few minutes ago, but never before midnight (so it is always "Today"). */
const today = new Date(Math.max(Date.now() - 5 * 60_000, startOfToday + 1000)).toISOString();
/** Yesterday at noon. */
const yesterday = new Date(startOfToday - 12 * 3600_000).toISOString();

const blocked = {
  id: "a1",
  created_at: today,
  action: "DRIVER_BLOCKED",
  action_label: "Blocked driver",
  module: "drivers",
  entity_type: "driver",
  entity_id: DRIVER,
  entity_label: "Ravi Kumar (T2D0042)",
  summary: "Blocked driver Ravi Kumar (T2D0042)",
  reason: "Fake documents",
  before_state: { status: "active" },
  after_state: { status: "blocked" },
  metadata: { method: "PATCH", path: `/api/drivers/${DRIVER}`, status: 200, requestId: "req-9", request: { status: "blocked", status_reason: "Fake documents" } },
  ip: "10.0.0.7",
  user_agent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
  admin_id: SUPER_ADMIN.id,
  admin_name: "Asha Admin",
  admin_email: "asha@t2drive.test",
  admin_role: "super_admin",
  sensitive: true,
};

const roleChange = {
  ...blocked,
  id: "a2",
  created_at: yesterday,
  action: "ROLE_PERMISSIONS_CHANGED",
  action_label: "Changed permissions of role",
  module: "roles",
  entity_type: "role",
  entity_id: "r1",
  entity_label: "Ops",
  summary: "Changed permissions of role Ops · +1 −1 permissions",
  reason: null,
  before_state: { permissions: ["drivers.read", "trips.read"] },
  after_state: { permissions: ["drivers.read", "drivers.update"] },
  admin_id: "33333333-3333-4333-8333-333333333333",
  admin_name: "Bala Ops",
};

const meta = {
  modules: [
    { value: "drivers", label: "Drivers", count: 1 },
    { value: "roles", label: "Roles", count: 1 },
  ],
  actions: [
    { value: "DRIVER_BLOCKED", label: "Blocked driver", module: "drivers", count: 1, sensitive: true },
    { value: "ROLE_PERMISSIONS_CHANGED", label: "Changed permissions of role", module: "roles", count: 1, sensitive: true },
  ],
  admins: [
    { id: SUPER_ADMIN.id, name: "Asha Admin", count: 1 },
    { id: "33333333-3333-4333-8333-333333333333", name: "Bala Ops", count: 1 },
  ],
  stats: { today: 4, admins_today: 2, sensitive_7d: 3, week: 12 },
};

function mockLog(api: MockApi) {
  api.on("GET", /^\/api\/activity-log\/meta$/, ok(meta));
  api.on("GET", /^\/api\/activity-log$/, (req) => {
    const q = new URL(req.url()).searchParams;
    const items = [blocked, roleChange].filter((i) => !q.get("module") || i.module === q.get("module"));
    return ok({ items, pagination: { page: 1, limit: 25, total: items.length } });
  });
}

const listCalls = (api: MockApi) => api.calls("GET", /^\/api\/activity-log\?|^\/api\/activity-log$/).map((c) => new URL(c.path, "http://x").searchParams);

test.describe("Activity log", () => {
  test("lists who did what, grouped by day, with the header numbers", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    mockLog(api);
    await page.goto("/activity-log");

    await expect(page.getByRole("heading", { name: "Activity log" })).toBeVisible();
    await expect(page.getByText("Actions today")).toBeVisible();
    await expect(page.locator("section[aria-label='Today']")).toContainText("Asha Admin");
    await expect(page.locator("section[aria-label='Today']")).toContainText("blocked driver Ravi Kumar (T2D0042)");
    await expect(page.locator("section[aria-label='Yesterday']")).toContainText("Bala Ops");
    await expect(page.getByText("“Fake documents”")).toBeVisible();
    await expect(page.getByText("2 entries")).toBeVisible();
  });

  test("opens an entry to show before and after, the reason and where it came from", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    mockLog(api);
    await page.goto("/activity-log");
    await page.getByRole("button", { name: /blocked driver Ravi Kumar/ }).click();

    const drawer = page.getByRole("dialog");
    await expect(drawer.getByRole("heading", { name: "Blocked driver Ravi Kumar (T2D0042)" })).toBeVisible();
    await expect(drawer.getByText("Fake documents", { exact: true })).toBeVisible();
    const row = drawer.getByRole("row", { name: /Status/ });
    await expect(row.getByRole("cell").nth(1)).toHaveText("Active");
    await expect(row.getByRole("cell").nth(2)).toHaveText("Blocked");
    await expect(drawer.getByText("Chrome on macOS")).toBeVisible();
    await expect(drawer.getByText(`PATCH /api/drivers/${DRIVER}`)).toBeVisible();
    await expect(drawer.getByRole("link", { name: "Open record" })).toHaveAttribute("href", `/drivers/${DRIVER}`);
    await drawer.getByRole("button", { name: "Close" }).click();

    // Permission changes show as added / removed.
    await page.getByRole("button", { name: /changed permissions of role Ops/ }).click();
    await expect(page.getByRole("dialog").getByText("+ drivers.update")).toBeVisible();
    await expect(page.getByRole("dialog").getByText("− trips.read")).toBeVisible();
  });

  test("filters go to the server and into the address bar", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    mockLog(api);
    await page.goto("/activity-log");
    await expect(page.getByText("2 entries")).toBeVisible();

    await page.getByRole("combobox", { name: "Area" }).click();
    await page.locator(".ant-select-item-option").filter({ hasText: "Roles" }).click();
    await expect(page.getByText("1 entry")).toBeVisible();
    await expect.poll(() => listCalls(api).at(-1)?.get("module")).toBe("roles");
    await expect(page).toHaveURL(/module=roles/);

    await page.getByRole("switch").click();
    await expect.poll(() => listCalls(api).at(-1)?.get("sensitive")).toBe("true");

    await page.getByPlaceholder("Search names, records, reasons…").fill("ravi");
    await expect.poll(() => listCalls(api).at(-1)?.get("search")).toBe("ravi");

    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect.poll(() => [...(listCalls(api).at(-1)?.keys() || [])].filter((k) => k !== "page" && k !== "limit")).toEqual([]);
  });

  test("a link can open one driver's history, and export uses the same filters", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api);
    mockLog(api);
    api.on("GET", /^\/api\/activity-log\/export$/, ok({}));
    await page.goto(`/activity-log?relatedTo=${DRIVER}&entityType=driver`);
    await expect(page.getByText("Showing the history of one driver: Ravi Kumar (T2D0042)")).toBeVisible();
    await expect.poll(() => listCalls(api).at(-1)?.get("relatedTo")).toBe(DRIVER);

    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV" }).click();
    await download;
    const exported = api.calls("GET", /\/api\/activity-log\/export/).at(-1)!;
    expect(new URL(exported.path, "http://x").searchParams.get("relatedTo")).toBe(DRIVER);
  });

  test("needs audit permission; export needs audit.manage", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api, { ...SUPER_ADMIN, role: "admin", role_name: "ops", permissions: { dashboard: { read: true }, audit: { read: true } } });
    mockLog(api);
    await page.goto("/activity-log");
    await expect(page.getByText("2 entries")).toBeVisible();
    await expect(page.getByRole("button", { name: "Export CSV" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Activity log" })).toBeVisible();
  });

  test("hidden from admins without audit permission", async ({ page }) => {
    const api = await setup(page);
    await signIn(page, api, { ...SUPER_ADMIN, role: "admin", role_name: "ops", permissions: { dashboard: { read: true } } });
    mockLog(api);
    await page.goto("/activity-log");
    await expect(page.getByRole("heading", { name: "Activity log" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Activity log" })).toHaveCount(0);
    expect(listCalls(api)).toHaveLength(0);
  });
});
