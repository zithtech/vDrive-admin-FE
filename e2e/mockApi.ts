import type { BrowserContext, Page, Request, Route } from "@playwright/test";
import { expect } from "@playwright/test";

/**
 * Fake backend for browser tests.
 *  - Every /api request is answered here (the app calls /api on its own address).
 *  - Anything that isn't the app itself (socket, maps, fonts, analytics) is blocked.
 *  - Unmatched API calls get an empty success, so pages render their empty states.
 */
const APP_ORIGIN = "http://127.0.0.1:5199";

type Json = unknown;
type MockResponse = { status?: number; json: Json };
type Handler = (req: Request, body: Json) => MockResponse | Promise<MockResponse>;
interface MockRule {
  method: string;
  path: RegExp;
  handler: Handler;
}

export interface SentRequest {
  method: string;
  path: string;
  body: Json;
}

export class MockApi {
  private rules: MockRule[] = [];
  readonly sent: SentRequest[] = [];

  /** Answer with a fixed response (`ok(...)`, `fail(...)`) or a function of the request. Later rules win. */
  on(method: string, path: RegExp, handler: Handler | MockResponse) {
    const h: Handler = typeof handler === "function" ? handler : () => handler;
    this.rules.unshift({ method: method.toUpperCase(), path, handler: h });
    return this;
  }

  /** Requests sent to a path (newest last). */
  calls(method: string, path: RegExp) {
    return this.sent.filter((r) => r.method === method.toUpperCase() && path.test(r.path));
  }

  async install(context: BrowserContext) {
    // Block everything off the app's own address.
    await context.route((url) => url.origin !== APP_ORIGIN, (route) => route.abort());
    await context.route(
      (url) => url.origin === APP_ORIGIN && url.pathname.startsWith("/api/"),
      async (route: Route) => {
        const req = route.request();
        const url = new URL(req.url());
        let body: Json = null;
        try {
          body = req.postDataJSON();
        } catch {
          body = req.postData();
        }
        this.sent.push({ method: req.method(), path: url.pathname + url.search, body });

        const rule = this.rules.find((r) => r.method === req.method() && r.path.test(url.pathname));
        const res = rule ? await rule.handler(req, body) : { json: { success: true, data: req.method() === "GET" ? [] : {} } };
        return route.fulfill({
          status: res.status ?? 200,
          contentType: "application/json",
          body: JSON.stringify(res.json),
        });
      }
    );
  }
}

export const ok = (data: Json = {}, message = "OK"): MockResponse => ({ json: { success: true, message, data } });
export const fail = (status: number, message: string, code?: string): MockResponse => ({ status, json: { success: false, message, code } });

export const SUPER_ADMIN = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Asha Admin",
  email: "asha@t2drive.test",
  contact: "+91 98765 43210",
  role: "super_admin",
  role_name: null,
  created_at: "2026-01-15T10:00:00.000Z",
  permissions: {},
};

/** Start the app signed in as a super admin (token in storage, /me mocked). */
export async function signIn(page: Page, api: MockApi, user: Record<string, unknown> = SUPER_ADMIN) {
  api.on("GET", /^\/api\/auth\/me$/, ok(user));
  await page.addInitScript(() => localStorage.setItem("accessToken", "e2e-token"));
}

export async function setup(page: Page) {
  const api = new MockApi();
  await api.install(page.context());
  return api;
}

/** Types a 6-digit code into the OTP boxes once the first box has focus (and is empty). */
export async function typeCode(page: Page, code: string) {
  const first = page.locator(".ant-otp input").first();
  await expect(first).toBeFocused();
  await expect(first).toHaveValue("");
  await page.keyboard.type(code);
}
