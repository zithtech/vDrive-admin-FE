import type { Tax } from "../../store/slices/taxSlice";
import type { Tone } from "../ui";

export const num = (v: number | string | null | undefined) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

export const pct = (v: number | string) => `${Number(num(v).toFixed(2))}%`;

/** Where a tax ends up, following the same rules as the fare preview (useTaxedPricing). */
export type TaxKind = "gst" | "addon" | "collection" | "payout" | "unused";

export const kindOf = (t: Pick<Tax, "indian_tax">): TaxKind => {
  switch (t.indian_tax) {
    case "GST":
    case "CGST":
    case "SGST":
    case "IGST":
    case "UTGST":
      return "gst";
    case "VAT":
    case "SURCHARGE":
      return "addon";
    case "TCS":
      return "collection";
    case "TDS":
      return "payout";
    default:
      return "unused";
  }
};

export const KIND_META: Record<TaxKind, { label: string; appliesTo: string; tone: Tone }> = {
  gst: { label: "GST", appliesTo: "Rider fare", tone: "brand" },
  addon: { label: "Add-on", appliesTo: "Rider fare, on top of GST", tone: "sky" },
  collection: { label: "TCS", appliesTo: "Rider fare (collected by T2Drive)", tone: "sky" },
  payout: { label: "TDS", appliesTo: "Driver payout", tone: "amber" },
  unused: { label: "Other", appliesTo: "Not added to fares", tone: "gray" },
};

const GST_OPTIONS = ["GST", "CGST + SGST", "IGST", "CGST + UTGST"];

/** Only one GST option should be on at a time; returns a warning when several are. */
export const gstConflict = (active: Tax[]): string | null => {
  const on = new Set(active.filter((t) => kindOf(t) === "gst").map((t) => t.indian_tax));
  const options: string[] = [];
  if (on.has("GST")) options.push("GST");
  if (on.has("CGST") && on.has("SGST")) options.push("CGST + SGST");
  if (on.has("IGST")) options.push("IGST");
  if (on.has("CGST") && on.has("UTGST")) options.push("CGST + UTGST");
  if (on.has("SGST") && on.has("UTGST")) options.push("SGST and UTGST together");
  if (options.length > 1) return `More than one GST option is on (${options.join(", ")}). Riders should only pay one of: ${GST_OPTIONS.join(" · ")}.`;
  const dup = [...on].find((code) => active.filter((t) => t.indian_tax === code).length > 1);
  if (dup) return `Two ${dup} rates are on at the same time. Turn one off.`;
  return null;
};

export const TAX_NAMES: Record<string, string> = {
  GST: "Goods and Services Tax",
  CGST: "Central GST",
  SGST: "State GST",
  IGST: "Integrated GST",
  UTGST: "Union Territory GST",
  TDS: "Tax deducted at source",
  TCS: "Tax collected at source",
  VAT: "Value added tax",
  PT: "Professional tax",
  SURCHARGE: "Surcharge",
};
