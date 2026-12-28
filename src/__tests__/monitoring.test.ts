import { describe, expect, it } from "vitest";
import type { Breadcrumb, ErrorEvent } from "@sentry/react";
import { reportError, scrubBreadcrumb, scrubEvent, setMonitoringUser, stripQuery } from "../monitoring";

describe("monitoring scrubbing", () => {
  it("strips query strings and fragments", () => {
    expect(stripQuery("https://admin.test/reset-password?email=a@b.c#x")).toBe("https://admin.test/reset-password");
    expect(stripQuery("/api/drivers")).toBe("/api/drivers");
  });

  it("drops headers, cookies, bodies and everything but the user id", () => {
    const event = scrubEvent({
      type: undefined,
      request: {
        url: "https://admin.test/login?email=asha@t2drive.test",
        headers: { Authorization: "Bearer secret" },
        cookies: { sid: "x" },
        data: { password: "Hunter2!" },
        query_string: "email=asha@t2drive.test",
      },
      user: { id: "u1", email: "asha@t2drive.test", username: "Asha", ip_address: "1.2.3.4" },
    } as ErrorEvent);
    expect(event.request).toEqual({ url: "https://admin.test/login" });
    expect(event.user).toEqual({ id: "u1" });
    expect(JSON.stringify(event)).not.toMatch(/secret|Hunter2|asha/);
  });

  it("removes console breadcrumbs and query strings from navigation and fetch crumbs", () => {
    expect(scrubBreadcrumb({ category: "console", message: "payload {phone: 99}" })).toBeNull();
    const nav = scrubBreadcrumb({ category: "navigation", data: { from: "/login?email=a@b.c", to: "/dashboard" } }) as Breadcrumb;
    expect(nav.data).toEqual({ from: "/login", to: "/dashboard" });
    const xhr = scrubBreadcrumb({ category: "xhr", data: { url: "/api/x?phone=9", method: "GET", status_code: 500 } }) as Breadcrumb;
    expect(xhr.data).toEqual({ url: "/api/x", method: "GET", status_code: 500 });
  });

  it("does nothing without a DSN", () => {
    expect(() => {
      reportError(new Error("boom"));
      setMonitoringUser("u1");
    }).not.toThrow();
  });
});
