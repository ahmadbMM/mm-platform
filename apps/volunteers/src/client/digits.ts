/** Arabic-Indic, Persian, Devanagari (hi, ne) and Bengali digits as Western ones: a phone's keyboard types the digits of
 *  its own language in the search box, an arrival code or a mobile number. */
export const latin = (v: string): string => v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
  .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)).replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x9e6));
