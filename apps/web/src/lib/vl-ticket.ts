import { ENTRY_ID } from "./rating";
import type { TicketRow } from "./tickets";
import { vlIsDbl } from "./vlap";

// Victory Lap: a ticket, or buy one (the owner, 2026-10-23; the booking app's _vtTkHtml / renderVtGate,
// rentals migration 20261023160000). A booked Victory Lap place asks "Do you already have a ticket, or
// would you like to buy one?". Have one: saved, nothing more is asked. Buy one: the organiser's bank
// details and their bank letter (PDF), then a picture of the transfer receipt, which the database keeps
// (vl_receipts) for staff to confirm (the owner, 2026-10-24; staff_vl_receipt, rentals 20261024150000):
// only their Confirm marks the booking paid by transfer. The booking app asks it in a pop-up right
// after the place is booked; the site, which books nothing, asks it on the ticket (VlTicket), whose
// buttons open the same pop-up. The answer goes through customer_vl_ticket (app/api/account/vl-ticket).

export type VlTicketAnswer = "have" | "buy";

/** The organiser's account (the booking app's VL_BANK): Sports Fitness Unit Company at Riyad Bank, and
 *  their bank letter, served from the site's own files. */
export const VL_BANK = {
  name: "Sports Fitness Unit Company",
  nameAr: "شركة وحدة اللياقة الرياضية",
  bank: "Riyad Bank",
  bankAr: "بنك الرياض",
  iban: "SA7320000003000275159940",
  acct: "3000275159940",
  pdf: "/site/victory-lap-bank-letter.pdf",
} as const;

/** Arena Heros' account (the owner, 2026-11-02; the booking app's AR_BANK): the beneficiary's name as the owner gave
 *  it, in Arabic, in every language. No bank letter. */
export const AH_BANK = {
  name: "شركة قاف فاء لتقنية المعلومات",
  nameAr: "شركة قاف فاء لتقنية المعلومات",
  bank: "Bank Albilad",
  bankAr: "بنك البلاد",
  iban: "SA6115000615128816720008",
  acct: "615128816720008",
} as const;

/** The account's name and bank in the reader's language: Arabic on the Arabic page, English on every other, Urdu among them (the owner, 2026-12-25), as the booking app does. */
export const vlBankWords = (locale: string, b: { name: string; nameAr: string; bank: string; bankAr: string } = VL_BANK): { name: string; bank: string } =>
  locale === "ar" ? { name: b.nameAr, bank: b.bankAr } : { name: b.name, bank: b.bank };

/** An IBAN as it is read out, in groups of four (_vtIbanFmt). */
export const ibanGroups = (v: string): string => v.replace(/(.{4})/g, "$1 ").trim();

/** The amount to transfer: the session's price, else the row's, else 150 SAR (Victory Lap's price per athlete). */
export const vlTicketAmount = (sessionPrice: number | null | undefined, rowPrice: number | null | undefined): number =>
  sessionPrice != null && sessionPrice > 0 ? sessionPrice : rowPrice != null && rowPrice > 0 ? rowPrice : 150;

/** The receipt picture as the database takes it (vl_receipts_img_chk): a JPEG, PNG or WebP data: URL of 3 MB at most. */
export const RECEIPT_MAX = 3_000_000;
export const receiptOk = (v: unknown): v is string =>
  typeof v === "string" && v.length <= RECEIPT_MAX && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);

/** The answer a ticket posts, read safely: {entryId, answer, img} with a booking id, 'have' or 'buy', and
 *  a receipt only with 'buy'; else null. */
export function vlTicketBody(body: unknown): { entryId: string; answer: VlTicketAnswer; img: string | null } | null {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!b || typeof b.entryId !== "string" || !ENTRY_ID.test(b.entryId)) return null;
  const a = typeof b.answer === "string" ? b.answer.trim().toLowerCase() : "";
  if (a !== "have" && a !== "buy") return null;
  const img = b.img == null || b.img === "" ? null : b.img;
  if (img !== null && (a !== "buy" || !receiptOk(img))) return null;
  return { entryId: b.entryId, answer: a, img };
}

/** What the ticket's line shows on a date paid on the organiser's website (the booking app's _vkTkHtml, 2026-12-28;
 *  lib/vlap.ts vlKamin): nothing (a past, done or waitlisted place; a database without the question), "You are
 *  registered and paid" once the athlete said so ('have'), else the step still to do, whatever the place's own
 *  payment says. */
export type VlKaminView = "none" | "done" | "need";
export function vlKaminView(r: Pick<TicketRow, "status" | "vlTicket"> | undefined, past: boolean): VlKaminView {
  if (!r || past || r.vlTicket === undefined || r.status === "done" || r.status === "waitlist") return "none";
  return r.vlTicket === "have" ? "done" : "need";
}

/** Which registration a place makes on the organiser's website (the booking app's _vkCase): "" a Singles place, its own;
 *  "d" a Doubles place with its team's code, where ONE registration and payment covers both partners (each still holds
 *  their own place here); "p" a Doubles place with no team yet, waiting for our team to pair it: nothing to register
 *  until then, so no link, no code and no button. */
export type VlKaminCase = "" | "d" | "p";
export const vlKaminCase = (v: { race: string | null; team: string | null } | null | undefined): VlKaminCase =>
  !v || !vlIsDbl(v.race) ? "" : v.team ? "d" : "p";

/** The members' discount code at the organiser's checkout, as customer_vl_code answers it ({code, pct} to a signed-in
 *  Community member, null to anybody else): the code and the percent it takes off (0 when not said), or null for
 *  anything else. The code is in no file of this site: only what the database answered is shown. */
export type VlCode = { code: string; pct: number };
export function vlCodeOf(raw: unknown): VlCode | null {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  const code = o && typeof o.code === "string" ? o.code.trim() : "";
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(code)) return null;
  const pct = Number(o!.pct);
  return { code, pct: Number.isInteger(pct) && pct >= 1 && pct <= 100 ? pct : 0 };
}
/** A session's id as the code's route takes it. */
export const VL_SESSION_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** What the ticket's line shows (_vtTkHtml): nothing (a past, done or waitlisted place; a database
 *  without the question yet; a place staff marked paid with no answer), the question, "You have a
 *  ticket", the receipt still to send, the receipt sent and waiting for staff, or the receipt confirmed. */
export type VlTicketView = "none" | "ask" | "have" | "buy" | "sent" | "paid";
export function vlTicketView(r: Pick<TicketRow, "status" | "paid" | "vlTicket" | "vlReceiptAt"> | undefined, past: boolean, arena = false): VlTicketView {
  if (!r || past || r.vlTicket === undefined || r.status === "done" || r.status === "waitlist") return "none";
  if (r.vlReceiptAt) return r.paid ? "paid" : "sent";
  if (arena) return r.paid ? "none" : "buy"; // Arena Heros: no question and no "I have a ticket" (2026-11-02)
  if (r.vlTicket === "have") return "have";
  if (r.vlTicket === "buy") return r.paid ? "none" : "buy"; // marked paid at the desk: no receipt to ask for (bug hunt 2026-11-10)
  return r.paid ? "none" : "ask";
}
