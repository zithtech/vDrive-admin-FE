import { expect, test, type Page } from "@playwright/test";
import { fail, ok, setup, signIn, type MockApi } from "./mockApi";

const STUCK_ID = "aaaaaaaa-0000-4000-8000-000000000953";
const PAID_ID = "aaaaaaaa-0000-4000-8000-000000000941";

const base = {
  user_id: "bbbbbbbb-0000-4000-8000-000000000001",
  user_name: "Meena Rider",
  user_phone: "+919800000001",
  user_code: "T2DU-00001",
  driver_id: "cccccccc-0000-4000-8000-000000000001",
  driver_name: "Ravi Driver",
  driver_phone: "+919800000002",
  driver_code: "T2D-0001",
  vehicle_id: null,
  car_number: "TN01AB1234",
  car_type: "Swift",
  ride_type: "ONE_WAY",
  service_type: "DRIVER_ONLY",
  booking_type: "LIVE",
  pickup_lat: 13.0,
  pickup_lng: 80.2,
  pickup_address: "Anna Nagar, Chennai",
  drop_lat: 13.1,
  drop_lng: 80.3,
  drop_address: "Egmore, Chennai",
  distance_km: 8.2,
  Estimate_km: 8.2,
  trip_duration_minutes: 25,
  waiting_time_minutes: 0,
  base_fare: 300,
  waiting_charges: 0,
  driver_allowance: 0,
  platform_fee: 20,
  discount: 0,
  total_fare: 320,
  fare: 320,
  paid_amount: 0,
  cancel_reason: null,
  cancel_by: null,
  notes: null,
  created_at: "2026-11-09T11:00:00.000Z",
  updated_at: "2026-11-09T11:12:36.000Z",
  scheduled_start_time: "2026-11-09T11:10:55.000Z",
  original_scheduled_start_time: "2026-11-09T11:10:55.000Z",
  assigned_at: "2026-11-09T11:02:00.000Z",
  arrived_at: "2026-11-09T11:12:36.000Z",
  started_at: null,
  ended_at: null,
  actual_pickup_time: null,
  actual_drop_time: null,
};

const ACCEPTED_WHY = "A driver has already accepted this trip. To change drivers, cancel it and book again.";
const stuckActions = {
  assign: { ok: false, why: ACCEPTED_WHY },
  notify: { ok: false, why: "Only a trip that is still looking for a driver can be sent to nearby drivers." },
  fare: { ok: true },
  cancel: { ok: true },
  complete: { ok: false, why: "Only a trip that has started can be marked completed." },
};
const stuck = {
  ...base,
  trip_id: STUCK_ID,
  trip_code: "T2Dtrip-0953",
  trip_status: "ARRIVED",
  payment_status: "PENDING",
  payment_state: "pending",
  issues: [{ code: "STUCK", severity: "critical" }],
  actions: stuckActions,
};
const paid = {
  ...base,
  trip_id: PAID_ID,
  trip_code: "T2Dtrip-0941",
  trip_status: "COMPLETED",
  payment_status: "PAID",
  payment_state: "paid",
  paid_amount: 320,
  issues: [],
};

const counts = { all: 2, attention: 1, finding_driver: 0, upcoming: 0, driver_on_way: 1, on_trip: 0, completed: 1, cancelled: 0, mid_cancelled: 0 };
const now = { findingDriver: 0, driverOnWay: 1, onTrip: 0, upcoming: 0, attention: 3, issues: { OPEN_SOS: 0, STUCK: 1, NO_DRIVER_SOON: 0, UNPAID: 2 } };
const pageOf = (trips: unknown[], total = trips.length) => ok({ trips, total, page: 1, limit: 20, counts, totals: { completedFare: 320, completedPaid: 1 }, now });

const detail = {
  ...stuck,
  trip_transactions: [
    { id: "t1", trip_id: STUCK_ID, sequence_no: 1, event_type: "trip_requested", status: "success", actor_type: "user", actor_id: null, actor_name: "Meena Rider", changed_fields: null, old_value: null, new_value: {}, notes: null, metadata: null, event_at: "2026-11-09T11:00:00.000Z" },
    { id: "t2", trip_id: STUCK_ID, sequence_no: 2, event_type: "trip_accepted", status: "success", actor_type: "driver", actor_id: null, actor_name: "Ravi Driver", changed_fields: ["trip_status"], old_value: null, new_value: {}, notes: null, metadata: null, event_at: "2026-11-09T11:02:00.000Z" },
  ],
  sos_events: [],
  cancel_outcome: { becomes: "CANCELLED", fee: "none", refund: "none", paidAmount: 0 },
};

const lastList = (api: MockApi) => new URLSearchParams(api.calls("GET", /^\/api\/trips\/list\?/).at(-1)?.path.split("?")[1] ?? "");

async function openTrips(page: Page, api: MockApi, path = "/TripDetails") {
  await page.goto(path);
  await page.locator(".bl-root").waitFor({ state: "detached" }).catch(() => undefined);
}

test.describe("Trips", () => {
  let api: MockApi;

  test.beforeEach(async ({ page }) => {
    api = await setup(page);
    await signIn(page, api);
    api.on("GET", /^\/api\/trips\/list$/, pageOf([stuck, paid]));
    api.on("GET", /^\/api\/trips\/details\//, ok(detail));
  });

  test("lists today's trips from the server, with every status labelled", async ({ page }) => {
    await openTrips(page, api);
    await expect(page.getByRole("row", { name: /T2Dtrip-0953/ })).toBeVisible();
    const row = page.getByRole("row", { name: /T2Dtrip-0953/ });
    await expect(row.getByText("Driver arrived")).toBeVisible();
    await expect(row.getByText("Stuck")).toBeVisible();
    await expect(page.getByRole("row", { name: /T2Dtrip-0941/ }).getByText("Paid")).toBeVisible();

    const q = lastList(api);
    const today = new Date().toLocaleDateString("en-CA");
    expect(q.get("from")).toBe(today);
    expect(q.get("to")).toBe(today);
    expect(q.get("view")).toBe("all");
    expect(q.get("page")).toBe("1");

    // Tabs show the server's counts.
    await expect(page.getByRole("tab", { name: /Completed/ })).toContainText("1");
    await expect(page.getByRole("tab", { name: /Driver on the way/ })).toContainText("1");
  });

  test("the attention banner looks across every date and filters by issue", async ({ page }) => {
    await openTrips(page, api);
    const banner = page.getByRole("status").filter({ hasText: "need attention" });
    await expect(banner).toContainText("3 trips need attention");
    await expect(banner).toContainText("1 stuck");
    await expect(banner).toContainText("2 unpaid");

    await banner.getByRole("button", { name: "Show them" }).click();
    await expect.poll(() => lastList(api).get("view")).toBe("attention");
    expect(lastList(api).get("from")).toBeNull();
    await expect(page).toHaveURL(/view=attention/);
    await expect(page).toHaveURL(/dates=all/);

    await page.getByRole("group", { name: "Filter by issue" }).getByRole("button", { name: "Unpaid" }).click();
    await expect.poll(() => lastList(api).get("issue")).toBe("UNPAID");
  });

  test("search is sent after a pause and kept in the URL", async ({ page }) => {
    await openTrips(page, api);
    await page.getByPlaceholder(/Trip code, rider/).fill("Ravi");
    await expect.poll(() => lastList(api).get("search")).toBe("Ravi");
    await expect(page).toHaveURL(/q=Ravi/);
  });

  test("a row opens the trip, loaded on its own with its history", async ({ page }) => {
    await openTrips(page, api);
    await page.getByRole("row", { name: /T2Dtrip-0953/ }).click();
    await expect.poll(() => api.calls("GET", /^\/api\/trips\/details\//).length).toBeGreaterThan(0);
    expect(api.calls("GET", /^\/api\/trips\/details\//)[0].path).toBe(`/api/trips/details/${STUCK_ID}`);
    const drawer = page.locator(".vd-trip-drawer");
    await expect(drawer.getByRole("heading", { name: "T2Dtrip-0953" })).toBeVisible();
    await expect(drawer.getByRole("list", { name: "Needs attention" })).toContainText("Stuck.");
    await expect(drawer.getByText("Driver accepted")).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`selected=${STUCK_ID}`));

    await drawer.getByRole("button", { name: "Close" }).click();
    await expect(page).not.toHaveURL(/selected=/);
  });

  test("a deep link by trip code opens that trip", async ({ page }) => {
    await openTrips(page, api, "/TripDetails?selected=T2Dtrip-0953");
    await expect(page.locator(".vd-trip-drawer").getByRole("heading", { name: "T2Dtrip-0953" })).toBeVisible();
    expect(api.calls("GET", /^\/api\/trips\/details\//)[0].path).toBe("/api/trips/details/T2Dtrip-0953");
  });

  test("a trip that won't load says so and can be retried", async ({ page }) => {
    api.on("GET", /^\/api\/trips\/details\//, fail(404, "Trip not found"));
    await openTrips(page, api, "/TripDetails?selected=T2Dtrip-9999");
    const drawer = page.locator(".vd-trip-drawer");
    await expect(drawer.getByRole("alert")).toContainText("Trip not found");
    api.on("GET", /^\/api\/trips\/details\//, ok({ ...detail, trip_code: "T2Dtrip-9999" }));
    await drawer.getByRole("button", { name: "Try again" }).click();
    await expect(drawer.getByRole("heading", { name: "T2Dtrip-9999" })).toBeVisible();
  });

  test("a failed list shows the error once, with a retry", async ({ page }) => {
    api.on("GET", /^\/api\/trips\/list$/, fail(500, "Database is down"));
    await openTrips(page, api);
    await expect(page.getByRole("alert").filter({ hasText: "Database is down" })).toHaveCount(1);
    await expect(page.getByText("No trips yet")).toHaveCount(0);
    api.on("GET", /^\/api\/trips\/list$/, pageOf([paid]));
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("row", { name: /T2Dtrip-0941/ })).toBeVisible();
  });

  test("export downloads every matching trip, not just the page", async ({ page }) => {
    await openTrips(page, api);
    await page.getByRole("button", { name: "Export" }).click();
    await expect.poll(() => api.calls("GET", /^\/api\/trips\/list\/export/).length).toBe(1);
    const q = new URLSearchParams(api.calls("GET", /^\/api\/trips\/list\/export/)[0].path.split("?")[1]);
    expect(q.get("page")).toBeNull();
    expect(q.get("limit")).toBeNull();
    expect(q.get("view")).toBe("all");
  });
  test("an action the trip doesn't allow is disabled, with the reason", async ({ page }) => {
    await openTrips(page, api);
    await page.getByRole("button", { name: "Actions for trip T2Dtrip-0953" }).click();
    const item = page.getByRole("menuitem", { name: "Move to another driver" });
    await expect(item).toHaveAttribute("aria-disabled", "true");
    await item.hover();
    await expect(page.getByRole("tooltip").filter({ hasText: "already accepted" })).toBeVisible();
  });

  test("a stuck trip can be cancelled from its warning, with the money outcome shown", async ({ page }) => {
    api.on("POST", /^\/api\/trips\/[^/]+\/actions\/cancel$/, ok(null, "Trip T2Dtrip-0953 cancelled."));
    await openTrips(page, api, `/TripDetails?selected=${STUCK_ID}`);
    const drawer = page.locator(".vd-trip-drawer");
    await drawer.getByRole("list", { name: "Needs attention" }).getByRole("button", { name: "Cancel the trip" }).click();

    const modal = page.getByRole("dialog", { name: /^Cancel trip/ });
    await expect(modal).toContainText("No cancellation fee");
    await expect(modal).toContainText("nothing to refund");
    const confirm = modal.getByRole("button", { name: "Cancel trip" });
    await expect(confirm).toBeDisabled();
    await modal.getByRole("radio", { name: "Rider didn't show up" }).click();
    await modal.getByLabel(/Notes/).fill("Rider unreachable for 40 minutes");
    await confirm.click();

    await expect.poll(() => api.calls("POST", /\/actions\/cancel$/).length).toBe(1);
    expect(api.calls("POST", /\/actions\/cancel$/)[0]).toMatchObject({
      path: `/api/trips/${STUCK_ID}/actions/cancel`,
      body: { cancel_reason: "NO_SHOW", reason: "Rider unreachable for 40 minutes" },
    });
    await expect(page.getByText("Trip T2Dtrip-0953 cancelled.")).toBeVisible();
    await expect(modal).toBeHidden();
  });

  test("a fare change needs a reason", async ({ page }) => {
    api.on("POST", /^\/api\/trips\/[^/]+\/actions\/fare$/, ok(null, "Fare changed to ₹280."));
    await openTrips(page, api);
    await page.getByRole("button", { name: "Actions for trip T2Dtrip-0953" }).click();
    await page.getByRole("menuitem", { name: "Change fare" }).click();
    const modal = page.getByRole("dialog").filter({ hasText: "Change fare" });
    await modal.getByLabel("New total").fill("280");
    const save = modal.getByRole("button", { name: "Save new fare" });
    await expect(save).toBeDisabled();
    await modal.getByLabel(/Reason/).fill("Toll paid in cash by rider");
    await save.click();
    await expect.poll(() => api.calls("POST", /\/actions\/fare$/).length).toBe(1);
    expect(api.calls("POST", /\/actions\/fare$/)[0].body).toEqual({ total_fare: 280, reason: "Toll paid in cash by rider" });
  });

  test("a refusal from the server is shown in the dialog, which stays open", async ({ page }) => {
    api.on("POST", /^\/api\/trips\/[^/]+\/actions\/fare$/, fail(409, "This trip is priced by time: the server calculates the fare."));
    await openTrips(page, api);
    await page.getByRole("button", { name: "Actions for trip T2Dtrip-0953" }).click();
    await page.getByRole("menuitem", { name: "Change fare" }).click();
    const modal = page.getByRole("dialog").filter({ hasText: "Change fare" });
    await modal.getByLabel("New total").fill("280");
    await modal.getByLabel(/Reason/).fill("Toll paid in cash by rider");
    await modal.getByRole("button", { name: "Save new fare" }).click();
    await expect(modal.getByRole("alert")).toContainText("priced by time");
    await expect(modal).toBeVisible();
  });

  test("a live trip the driver never ended can be marked completed", async ({ page }) => {
    const live = { ...stuck, trip_status: "LIVE", started_at: "2026-11-09T11:20:00.000Z", actions: { ...stuckActions, complete: { ok: true } } };
    api.on("GET", /^\/api\/trips\/list$/, pageOf([live]));
    api.on("GET", /^\/api\/trips\/details\//, ok({ ...detail, ...live }));
    api.on("POST", /^\/api\/trips\/[^/]+\/actions\/complete$/, ok(null, "Trip T2Dtrip-0953 marked completed."));
    await openTrips(page, api);
    await page.getByRole("button", { name: "Actions for trip T2Dtrip-0953" }).click();
    await page.getByRole("menuitem", { name: "Mark completed" }).click();
    const modal = page.getByRole("dialog").filter({ hasText: "Mark trip completed" });
    await expect(modal).toContainText("the payment is marked as paid");
    await modal.getByLabel(/Reason/).fill("Driver confirmed the drop by phone");
    await modal.getByRole("button", { name: "Mark completed" }).click();
    await expect.poll(() => api.calls("POST", /\/actions\/complete$/).length).toBe(1);
    expect(api.calls("POST", /\/actions\/complete$/)[0].body).toEqual({ reason: "Driver confirmed the drop by phone" });
  });
  test("the timeline shows what admins did, with their reasons, beside the booking events", async ({ page }) => {
    api.on(
      "GET",
      /^\/api\/trips\/details\//,
      ok({
        ...detail,
        admin_actions: [
          { id: "a1", action: "TRIP_FARE_CHANGED", label: "Changed fare of trip", detail: "₹300 → ₹320", reason: "Toll paid in cash", admin_name: "Asha", created_at: "2026-11-09T11:05:00.000Z" },
        ],
      })
    );
    await openTrips(page, api, `/TripDetails?selected=${STUCK_ID}`);
    const drawer = page.locator(".vd-trip-drawer");
    await expect(drawer).toContainText("3 events, newest first, with 1 by admins");
    await drawer.getByRole("button", { name: "Admin", exact: true }).click();
    await expect(drawer).toContainText("Changed fare of trip");
    await expect(drawer).toContainText("₹300 → ₹320");
    await expect(drawer).toContainText("Reason: Toll paid in cash");
    await expect(drawer).toContainText("Admin · Asha");
    await expect(drawer).not.toContainText("Driver accepted");
  });

  test("money and calls about the trip are listed with it", async ({ page }) => {
    api.on(
      "GET",
      /^\/api\/trips\/details\//,
      ok({
        ...detail,
        refunds: [{ id: "r1", party_type: "CUSTOMER", paid_paise: 32000, charge_paise: 0, refund_paise: 32000, reason: null, status: "PENDING", failure_reason: null, created_at: "2026-11-09T12:00:00.000Z", approved_at: null }],
        penalties: [{ id: "n1", party_type: "DRIVER", amount_paise: 5000, outstanding_paise: 5000, status: "APPROVED", reason: "Late cancel", review_note: null, compensation_paise: 0, compensation_status: "NONE", created_at: "2026-11-09T12:00:00.000Z" }],
        calls: [{ id: "c1", direction: "inbound", party_type: "user", caller_name: null, phone_number: "+919800000001", reason: "trip_issue", outcome: "resolved", duration_seconds: 95, notes: "Rider asked where the driver was", started_at: "2026-11-09T11:30:00.000Z", handled_by_name: "Asha" }],
      })
    );
    await openTrips(page, api, `/TripDetails?selected=${STUCK_ID}`);
    const money = page.getByRole("list", { name: "Payments, refunds and penalties" });
    await expect(money).toContainText("Refund to the rider");
    await expect(money).toContainText("₹320");
    await expect(money).toContainText("Waiting for approval");
    await expect(money).toContainText("Cancellation penalty · driver");
    await expect(money).toContainText("₹50 still owed");
    const calls = page.getByRole("list", { name: "Calls about this trip" });
    await expect(calls).toContainText("From the rider");
    await expect(calls).toContainText("1:35 · Asha");
    await expect(calls).toContainText("Rider asked where the driver was");
  });

  test("a trip with nothing after the ride says so, and has no route to replay", async ({ page }) => {
    await openTrips(page, api, `/TripDetails?selected=${STUCK_ID}`);
    const drawer = page.locator(".vd-trip-drawer");
    await expect(drawer).toContainText("No online payment, refund or penalty is linked to this trip.");
    await expect(drawer).toContainText("No calls logged with this trip code.");
    await expect(drawer).toContainText("GPS: recorded once the trip starts.");
    await expect(drawer.getByRole("button", { name: "Replay route" })).toHaveCount(0);
  });

  test("the route replay loads the trip's GPS on demand", async ({ page }) => {
    api.on("GET", /^\/api\/trips\/details\/[^/]+$/, ok({ ...detail, route: { points: 3, started_at: "2026-11-09T11:20:00.000Z", ended_at: "2026-11-09T11:40:00.000Z" } }));
    api.on("GET", /^\/api\/trips\/details\/[^/]+\/route$/, ok({ trip_id: STUCK_ID, points: [{ lat: 13, lng: 80.2, speed: 8, heading: 0, recorded_at: "2026-11-09T11:20:00.000Z" }] }));
    await openTrips(page, api, `/TripDetails?selected=${STUCK_ID}`);
    const drawer = page.locator(".vd-trip-drawer");
    await expect(drawer).toContainText("GPS: 3 points from the driver's app");
    expect(api.calls("GET", /\/route$/)).toHaveLength(0);
    await drawer.getByRole("button", { name: "Replay route" }).click();
    const modal = page.getByRole("dialog", { name: /Route replay/ });
    await expect(modal).toContainText("Maps are not set up");
    expect(api.calls("GET", /\/route$/)[0].path).toBe(`/api/trips/details/${STUCK_ID}/route`);
  });

  test("people link to their profiles and call history", async ({ page }) => {
    await openTrips(page, api, `/TripDetails?selected=${STUCK_ID}`);
    const drawer = page.locator(".vd-trip-drawer");
    await drawer.getByRole("button", { name: "Driver call history" }).click();
    await expect(page).toHaveURL(new RegExp(`/drivers/${base.driver_id}\\?tab=calls$`));
    await page.goBack();
    await page.locator(".vd-trip-drawer").getByRole("button", { name: "Open rider profile" }).click();
    await expect(page).toHaveURL(new RegExp(`/riders/${base.user_id}$`));
  });
});
