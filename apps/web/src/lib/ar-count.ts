/** Arabic counts a noun in two written forms after a number: the plural from 3 to 10 (and 103 to 110 ...), the singular
 *  otherwise ("5 جولات", "11 جولة": the booking app's mrRidesU, RideRecord.text.ts). Whether `n` takes the plural; a
 *  number already written out for the page (grouped, or in Arabic digits) is read as well. */
export function arFew(n: number | string): boolean {
  const s = String(n).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
  const k = Number(s || "0") % 100;
  return k >= 3 && k <= 10;
}
