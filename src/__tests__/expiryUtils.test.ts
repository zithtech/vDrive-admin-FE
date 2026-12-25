import { describe, expect, it } from "vitest";
import { effectiveExpiry, parseOcr } from "../components/DriverProfile/expiryUtils";

describe("parseOcr", () => {
  it("reads DD/MM/YYYY and DD-MM-YYYY", () => {
    expect(parseOcr("05/03/2030")).toBe("2030-03-05");
    expect(parseOcr(" 05-03-2030 ")).toBe("2030-03-05");
  });

  it("clamps the day to the month, as the server does", () => {
    expect(parseOcr("31/02/2030")).toBe("2030-02-28");
    expect(parseOcr("31/02/2028")).toBe("2028-02-29");
    expect(parseOcr("31/04/2030")).toBe("2030-04-30");
  });

  it("rejects anything else", () => {
    for (const v of [
      null,
      undefined,
      "",
      "2030-03-05",
      "5/3/2030",
      "00/03/2030",
      "05/13/2030",
      "32/01/2030",
      "05/03/1900",
      "junk",
    ]) {
      expect(parseOcr(v)).toBeNull();
    }
  });
});

describe("effectiveExpiry", () => {
  const ocrOnly = { ocr_extracted_expiry: "10/06/2031" };

  it("prefers the admin date over OCR", () => {
    expect(effectiveExpiry({ expiry_date: "2030-01-15", ...ocrOnly })).toEqual({
      date: "2030-01-15",
      source: "admin",
    });
  });

  it("falls back to OCR, then to extracted_data", () => {
    expect(effectiveExpiry(ocrOnly)).toEqual({ date: "2031-06-10", source: "ocr" });
    expect(effectiveExpiry({ extracted_data: { extracted_expiry: "01-02-2032" } })).toEqual({
      date: "2032-02-01",
      source: "ocr",
    });
    expect(
      effectiveExpiry({
        ocr_extracted_expiry: "bad",
        extracted_data: { extracted_expiry: "01-02-2032" },
      }),
    ).toEqual({
      date: "2032-02-01",
      source: "ocr",
    });
  });

  it("uses a just-saved override, and null means cleared", () => {
    expect(effectiveExpiry({ expiry_date: "2030-01-15", ...ocrOnly }, "2033-03-03")).toEqual({
      date: "2033-03-03",
      source: "admin",
    });
    expect(effectiveExpiry({ expiry_date: "2030-01-15", ...ocrOnly }, null)).toEqual({
      date: "2031-06-10",
      source: "ocr",
    });
    expect(effectiveExpiry({ expiry_date: "2030-01-15" }, null)).toBeNull();
  });

  it("returns null when nothing is known", () => {
    expect(effectiveExpiry({})).toBeNull();
  });
});
