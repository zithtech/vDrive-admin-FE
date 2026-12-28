import dayjs from "dayjs";

/** Document types that carry an expiry date worth tracking. */
export const EXPIRING_DOC_TYPES = ["driving_license", "police_verification"];

export interface EffectiveExpiry {
  /** YYYY-MM-DD */
  date: string;
  source: "admin" | "ocr";
}

/** "DD/MM/YYYY" or "DD-MM-YYYY" as YYYY-MM-DD, day clamped to the month (same as the server). */
export const parseOcr = (v?: string | null): string | null => {
  const m = v ? /^\s*(\d{2})[/-](\d{2})[/-](\d{4})\s*$/.exec(v) : null;
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1950 || year > 2150) return null;
  const first = dayjs(`${m[3]}-${m[2]}-01`);
  return first.date(Math.min(day, first.daysInMonth())).format("YYYY-MM-DD");
};

/**
 * The date an admin entered wins; otherwise what OCR read off the document.
 * `override` is a just-saved admin value (null = cleared), so the card updates before a reload.
 */
export function effectiveExpiry(
  doc: { expiry_date?: string | null; ocr_extracted_expiry?: string | null; extracted_data?: { extracted_expiry?: string } },
  override?: string | null,
): EffectiveExpiry | null {
  const admin = override !== undefined ? override : doc.expiry_date ? dayjs(doc.expiry_date).format("YYYY-MM-DD") : null;
  if (admin) return { date: admin, source: "admin" };
  const ocr = parseOcr(doc.ocr_extracted_expiry) || parseOcr(doc.extracted_data?.extracted_expiry);
  return ocr ? { date: ocr, source: "ocr" } : null;
}
