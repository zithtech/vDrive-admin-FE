import { describe, expect, it } from "vitest";
import { actionsFor, RIDER_ACTIONS } from "../components/Customers/riderActions";

describe("actionsFor", () => {
  it("never offers the status the rider already has", () => {
    for (const status of ["active", "inactive", "suspended", "blocked"]) {
      for (const a of actionsFor(status)) expect(RIDER_ACTIONS[a].status).not.toBe(status);
    }
  });

  it("offers the expected actions per status", () => {
    expect(actionsFor("active")).toEqual(["deactivate", "suspend", "block"]);
    expect(actionsFor("inactive")).toEqual(["activate", "suspend", "block"]);
    expect(actionsFor("suspended")).toEqual(["activate", "block"]);
    expect(actionsFor("blocked")).toEqual(["activate"]);
    expect(actionsFor("pending_verification")).toEqual(["activate", "suspend", "block"]);
  });

  it("needs a reason for every restriction, not for activation", () => {
    expect(RIDER_ACTIONS.activate.needsReason).toBe(false);
    for (const a of ["deactivate", "suspend", "block"] as const)
      expect(RIDER_ACTIONS[a].needsReason).toBe(true);
  });
});
