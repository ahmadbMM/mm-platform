import { idDialShown } from "@/lib/signup";
import { CARRIED } from "./quiet";

// The email or mobile already typed goes along when a refused sign-in leads to Create account ("No account has ...") and
// a refused sign-up to Sign in (the address already has an account). In the tab's storage, never in an address: read
// once, no older than ten minutes, and dropped by a sign-in and a sign-out (./quiet.ts forgetSignup).
export type Carry = { email?: string; cc?: string; phone?: string };

/** What was typed on the sign-in, as Create account's boxes hold it. */
export function carryOf(typed: string, cc: string): Carry {
  const v = typed.trim();
  return v.includes("@") ? { email: v } : { phone: v, cc: idDialShown(v) ? cc : "+966" };
}

export function putCarry(c: Carry): void {
  try { sessionStorage.setItem(CARRIED, JSON.stringify({ at: Date.now(), email: c.email, cc: c.cc, phone: c.phone })); } catch { /* storage off: the box starts empty */ }
}

export function takeCarry(now: number = Date.now()): Carry | null {
  try {
    const c = JSON.parse(sessionStorage.getItem(CARRIED) || "null") as (Carry & { at?: unknown }) | null;
    sessionStorage.removeItem(CARRIED);
    if (!c || typeof c.at !== "number" || now - c.at > 600_000) return null;
    const s = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
    const email = s(c.email, 254), phone = s(c.phone, 30), cc = s(c.cc, 5);
    return email ? { email } : phone ? { phone, cc: /^\+\d{1,4}$/.test(cc) ? cc : "+966" } : null;
  } catch { return null; }
}
