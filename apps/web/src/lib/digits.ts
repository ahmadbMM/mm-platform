/** Arabic-Indic, Persian, Devanagari and Bengali digits as ASCII (the booking app's _asciiDigits, Devanagari and Bengali
 *  added in its UX round, 2026-12-08): "१६५" and "১৬৫" are read as 165, never as nothing. So are the full-width digits
 *  a Japanese or Chinese keyboard types ("０５５": the site speaks both; full review 2026-12-24). The one helper every
 *  typed number, code and reference on the site goes through (the same set as lib/account-shared.ts DIGITS). */
export const toAsciiDigits = (s: string): string => s
  .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
  .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x0966))
  .replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - 0x09e6))
  .replace(/[\uFF10-\uFF19]/g, (c) => String(c.charCodeAt(0) - 0xff10));
