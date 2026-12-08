// CBN NFEM adapter (PRD §5.4 step 1). URL and fields verified against the bank on 2026-12-08 (docs/VERIFIED.md):
// the table on https://www.cbn.gov.ng/rates/ExchRateByCurrency.html is filled from the endpoint below.
//
// NOT CONNECTED to settlement, and usdngn stays disabled:
//  - rows carry a DATE only, no publication time, and the publication schedule was not found;
//  - which number the contract settles on is undecided (§19.2). The bank's footnote calls the volume-weighted
//    `weightedAvgRate` the official rate for the day; `closingrate` is a different column. Callers must choose.
export const CBN_NFEM_URL = "https://www.cbn.gov.ng/api/GetAllNFEM_Rates";

export type CbnField = "closingrate" | "weightedAvgRate";
export type CbnRate = { date: string /* YYYY-MM-DD */; price: number; field: CbnField };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "December-07-2026" → "2026-12-07"; anything else → null. */
export function cbnDate(s: unknown): string | null {
  const m = typeof s === "string" ? /^([A-Za-z]+)-(\d{2})-(\d{4})$/.exec(s) : null;
  const month = m ? MONTHS.indexOf(m[1]) + 1 : 0;
  if (!m || !month) return null;
  const iso = `${m[3]}-${String(month).padStart(2, "0")}-${m[2]}`;
  return new Date(`${iso}T00:00:00Z`).toISOString().startsWith(iso) ? iso : null;
}

/** The rate for `date`, or the newest one. Throws instead of guessing on any unexpected shape. */
export function parseCbnNfem(raw: string, field: CbnField, date?: string): CbnRate {
  const rows: unknown = JSON.parse(raw.replace(/^﻿/, ""));
  if (!Array.isArray(rows) || !rows.length) throw new Error("CBN: expected a non-empty list");
  const dated = rows.map((r) => ({ date: cbnDate(r?.ratedate), value: r?.[field] }));
  if (dated.some((r) => !r.date)) throw new Error("CBN: unreadable ratedate; the format may have changed");
  const wanted = date ?? dated.map((r) => r.date!).sort().at(-1)!;
  const hits = dated.filter((r) => r.date === wanted);
  if (hits.length !== 1) throw new Error(`CBN: ${hits.length} rows for ${wanted}`);
  const price = typeof hits[0].value === "string" && hits[0].value.trim() ? Number(hits[0].value) : NaN;
  if (!Number.isFinite(price) || price <= 0) throw new Error(`CBN: bad ${field} for ${wanted}`);
  return { date: wanted, price, field };
}

/** The response verbatim, for the archive (§5.4 step 2). */
export async function fetchCbnNfem(): Promise<string> {
  const res = await fetch(CBN_NFEM_URL, { cache: "no-store" });
  if (!res.ok) throw new Error(`CBN ${res.status}`);
  return res.text();
}
