// Builds public/share/xp/<kind>.jpg and <kind>-ar.jpg: the picture a shared link to a kind of session, or to one of
// its dates, shows until staff upload a photo of it (the Experiences rebuild, picks XB03-B and XF01, 2026-12-01;
// src/lib/xp/kind-meta.ts xpShareImage). 1200 x 630, as public/site/og.jpg is (scripts/share-image.mjs): the kind's
// own colour, its drawn mark and its name, once in English and once in Arabic. Built here and shipped as plain files,
// like og.jpg: the Worker draws no pictures, so nothing is rendered when a link is shared.
// Each card also in the two other shapes search engines ask of an event's picture, <kind>[-ar]-4x3.jpg (1200 x 900) and
// <kind>[-ar]-1x1.jpg (1200 x 1200): the same card drawn for that shape, its name under the mark instead of beside it,
// never cut out of the wide one, which would cut the name (src/lib/xp/kind-meta.ts xpEventImages; a public date's Event
// data lists the three).
// Only the kinds every visitor sees and the public texts name (src/lib/xp/kinds.ts: public, with a nameKey). A kind
// some visitors alone see has no card, and its links show the site's own picture.
// The names are the defaults of Experiences > Next dates (src/content/pages/experiences.ts); the colours and marks are
// src/lib/xp/kinds.ts and src/components/experiences/KindArt.tsx. A test (src/lib/__tests__/xp-kind-meta.test.ts)
// checks this list against them and that every file is here. After changing a name, a colour or a mark:
//   cd apps/web && node scripts/xp-share-images.mjs
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const W = 1200;
/** The end of the file's name, and the card's height. */
const SHAPES = [["", 630], ["-4x3", 900], ["-1x1", 1200]];

const GLYPH = {
  people: `<circle cx="9" cy="8.6" r="3.1"/><path d="M3.4 19.4c.6-3.2 2.8-5 5.6-5s5 1.8 5.6 5M15.2 5.9a3 3 0 0 1 0 5.6M17.6 14.6c1.7.6 2.8 2.2 3.1 4.8"/>`,
  wave: `<path d="M2.8 9.2c1.5-1.3 3.1-1.3 4.6 0s3.1 1.3 4.6 0 3.1-1.3 4.6 0 3.1 1.3 4.6 0M2.8 14.8c1.5-1.3 3.1-1.3 4.6 0s3.1 1.3 4.6 0 3.1-1.3 4.6 0 3.1 1.3 4.6 0"/>`,
  ticket: `<path d="M3.6 7.6A1.6 1.6 0 0 1 5.2 6h13.6a1.6 1.6 0 0 1 1.6 1.6V10a2 2 0 0 0 0 4v2.4a1.6 1.6 0 0 1-1.6 1.6H5.2a1.6 1.6 0 0 1-1.6-1.6V14a2 2 0 0 0 0-4zM14.4 6.6v1.6M14.4 11.2v1.6M14.4 15.8v1.6"/>`,
  clock: `<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.2 2"/>`,
  flag: `<path d="M5.4 21V3.8M5.4 4.4h11.8l-2.4 4 2.4 4H5.4"/>`,
  run: `<circle cx="14.9" cy="4.6" r="1.9"/><path d="M13.9 8.1l-2.5 4.9 3 2.4-.9 4.9M11.4 13l-3 1.6-2.6-1.2M13.6 8.6l-3.1.7-1.6 2.1M13.6 8.6l2.6 2.4 2.6-.6"/>`,
  lotus: `<path d="M12 4.6c-2.1 2.8-2.1 7 0 10.4 2.1-3.4 2.1-7.6 0-10.4zM12 15c-1.5-3.3-4.4-5.1-7.8-5.1.2 3.7 3.4 5.6 7.8 5.1zM12 15c1.5-3.3 4.4-5.1 7.8-5.1-.2 3.7-3.4 5.6-7.8 5.1zM4.6 18.6h14.8"/>`,
  bike: `<circle cx="5.9" cy="15.6" r="3.9"/><circle cx="18.1" cy="15.6" r="3.9"/><path d="M5.9 15.6L9.4 8.7l2.3 6.9zM9.4 8.7h6.4l-4.1 6.9M15.8 8.7l2.3 6.9M9.4 8.7L8.9 6.6M7.5 6.6h3M15.8 8.7l-.7-2.5h2.7"/>`,
};

/** slug, colour, mark, the English name, the Arabic name. */
export const XP_SHARE_KINDS = [
  ["open-sports-day", "#2f63ad", "bike", "Open Sports Day", "يوم الرياضة المفتوح"],
  ["saturday-ride", "#077a4b", "people", "Saturday Social Ride", "جولة السبت الاجتماعية"],
  ["pool", "#0d7d8f", "wave", "Triathlon Pool Session", "جلسة مسبح الترايثلون"],
  ["yoga", "#7e3f98", "lotus", "Hatha Yoga for Cyclists", "هاثا يوغا لراكبي الدراجات"],
  ["kaust-triathlon", "#1565b4", "wave", "KAUST Triathlon", "ترايثلون كاوست"],
  ["defe-run", "#a22b63", "run", "DEFE 5KM Run", "سباق دفء 5 كم"],
  ["run-for-her", "#c2416e", "run", "Run for Her", "نركض لأجلها"],
  ["victory-lap", "#0d0d0d", "flag", "Victory Lap", "فيكتوري لاب"],
  ["arena-heros", "#c81e27", "flag", "Arena Heros Hybrid Race", "سباق أرينا هيروز الهجين"],
  ["t100", "#0f766e", "clock", "T100 Triathlon Prep", "T100 التحضير للترايثلون"],
  ["national-day", "#00894a", "flag", "Saudi National Day Ride", "جولة اليوم الوطني السعودي"],
  ["events", "#6d28d9", "ticket", "Event", "فعالية"],
];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
/** A name on one or two lines: broken at a space once it is longer than a line holds. */
function lines(name, max) {
  if (name.length <= max) return [name];
  const words = name.split(" ");
  let best = [name], gap = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
    const d = Math.abs(a.length - b.length);
    if (Math.max(a.length, b.length) <= max + 4 && d < gap) { best = [a, b]; gap = d; }
  }
  return best;
}

const MARK = `<path d="M27.5 189 V49.75 A14.75 14.75 0 0 1 57 49.75 V170.25 A14.75 14.75 0 0 0 86.5 170.25 V49.75 A14.75 14.75 0 0 1 116 49.75 V165 A24 24 0 0 0 140 189 H195" fill="none" stroke="#fff" stroke-width="23.5" stroke-linecap="round" stroke-linejoin="round"/>`;
const EN_FONT = "Helvetica Neue, Helvetica, Arial, sans-serif";
const AR_FONT = "Geeza Pro, Noto Sans Arabic, sans-serif";

function card([, color, glyph, en, ar], arabic, H) {
  const name = arabic ? ar : en;
  const ls = lines(name, arabic ? 20 : 16);
  const tall = H > 630;
  const size = (ls.length > 1 || name.length > 14 ? 78 : 92) * (tall ? 1.2 : 1);
  const x = arabic ? W - 72 : 72;
  const anchor = arabic ? "end" : "start";
  const font = arabic ? AR_FONT : EN_FONT;
  // the wide card's name sits beside its drawn mark; a taller one's under it, in the room the height gives
  const y0 = tall ? H - 150 - (ls.length - 1) * size * 1.16 : 388 - (ls.length - 1) * (size * 0.58);
  const art = tall ? H - 520 : 480, artY = tall ? 160 : 90;
  const stroke = `fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <pattern id="st" width="46" height="46" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="46" fill="#fff" opacity=".07"/></pattern>
    <linearGradient id="sh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${color}"/>
  <rect width="${W}" height="${H}" fill="url(#st)"/>
  <rect width="${W}" height="${H}" fill="url(#sh)"/>
  <g transform="translate(${arabic ? 40 : W - 40 - art} ${artY}) scale(${art / 24})" ${stroke} stroke-width="1.5" opacity=".2">${GLYPH[glyph]}</g>
  <g transform="translate(${arabic ? W - 72 - 104 : 72} 70) scale(0.5)">${MARK}</g>
  <text x="${arabic ? W - 72 - 124 : 72 + 124}" y="136" text-anchor="${anchor}" font-family="${font}" font-weight="700" font-size="30" fill="#fff" opacity=".92">${arabic ? "تجارب مايكروموبيليتي" : "MicroMobility Experiences"}</text>
  ${ls.map((l, i) => `<text x="${x}" y="${y0 + i * size * 1.16}" text-anchor="${anchor}" font-family="${font}" font-weight="700" font-size="${size}" fill="#fff"${arabic ? "" : ` letter-spacing="-1.5"`}>${esc(l)}</text>`).join("\n  ")}
  <text x="${x}" y="${H - 64}" text-anchor="${anchor}" font-family="${EN_FONT}" font-weight="700" font-size="26" fill="#fff" opacity=".9" letter-spacing=".5">micromobility.sa/experiences</text>
</svg>`;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  await mkdir("public/share/xp", { recursive: true });
  for (const k of XP_SHARE_KINDS) {
    for (const arabic of [false, true]) {
      for (const [end, height] of SHAPES) {
        const file = `public/share/xp/${k[0]}${arabic ? "-ar" : ""}${end}.jpg`;
        const info = await sharp(Buffer.from(card(k, arabic, height))).jpeg({ quality: 84, mozjpeg: true }).toFile(file);
        console.log(`wrote ${file} (${Math.round(info.size / 1024)} KB)`);
      }
    }
  }
}
