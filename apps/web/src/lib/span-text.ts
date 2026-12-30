// A length of time in the page's words: "2 h 10 min", "45 min". Arabic counts in words, never in single letters (س، د):
// its hour and minute texts carry their four forms, "one|two|3 to 10|any other number" ("ساعة واحدة|ساعتان|{h} ساعات|{h} ساعة"),
// and `hm` joins the two ("26 ساعة و45 دقيقة"). No imports: a page's browser code uses it too.

/** The hours, the hours with minutes and the minutes, each with its places: {h} and {m}. */
export type SpanWords = { h: string; hm: string; m: string };

/** The form of `text` the number takes; a text with no forms is itself. */
function form(text: string, n: number): string {
  const f = text.split("|");
  if (f.length < 4) return text;
  const r = n % 100;
  return n === 1 ? f[0] : n === 2 ? f[1] : r >= 3 && r <= 10 ? f[2] : f[3];
}

/** `h` hours and `m` minutes: the hours alone on the hour, the minutes alone under one hour. */
export function spanText(h: number, m: number, w: SpanWords): string {
  const hours = form(w.h, h).replace("{h}", String(h)), minutes = form(w.m, m).replace("{m}", String(m));
  if (!h) return minutes;
  if (!m) return hours;
  const said = w.h.includes("|"); // the forms already carry their numbers
  return w.hm.replace("{h}", said ? hours : String(h)).replace("{m}", said ? minutes : String(m));
}
