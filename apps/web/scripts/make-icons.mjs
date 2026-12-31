// Builds the icons browsers and phones ask for by name, from the brand mark already in the site - no new
// artwork:
//   - src/app/favicon.ico: the tab icon (src/app/icon.png, the mark alone on a transparent square)
//     at 16, 32 and 48 px, for the /favicon.ico every browser and crawler asks for;
//   - src/app/apple-icon.png: 180 x 180 for a phone's home screen, which shows no transparency, so
//     the mark is drawn as the share image draws it (scripts/share-image.mjs): the logo's green on the brand black,
//     inside the margin iOS rounds off.
//   - apps/vendors and apps/volunteers static/icon-192.png and icon-512.png: the two portals' own on a phone's home
//     screen (their manifest.webmanifest), drawn the same, a little smaller for Android, which may cut a circle.
// Next serves the first two at /favicon.ico and /apple-icon.png and names them in every page's head;
// next.config.ts answers /apple-touch-icon.png (and -precomposed), the addresses iPhones and
// crawlers also ask for, with the same file.
// Run from apps/web after the mark changes: node scripts/make-icons.mjs
import { writeFileSync } from "node:fs";
import sharp from "sharp";

// The official mark, from the brand's own vector file (the owner, 2026-12-30: "it must be the same shape"); never redraw it.
const MARK = `<path d="M 152.36 173.07 C 138.62 173.07 127.45 161.9 127.45 148.17 L 127.45 54.28 C 127.45 39.91 115.76 28.22 101.39 28.22 C 87.02 28.22 75.33 39.91 75.33 54.28 L 75.33 169.72 C 75.33 171.57 73.83 173.07 71.98 173.07 C 70.13 173.07 68.62 171.57 68.62 169.72 L 68.62 54.28 C 68.62 39.91 56.93 28.22 42.57 28.22 C 28.2 28.22 16.51 39.91 16.51 54.28 L 16.51 195.78 L 39.21 195.78 L 39.21 54.28 C 39.21 52.44 40.72 50.93 42.57 50.93 C 44.41 50.93 45.92 52.44 45.92 54.28 L 45.92 169.72 C 45.92 184.09 57.61 195.78 71.98 195.78 C 86.34 195.78 98.03 184.09 98.03 169.72 L 98.03 54.28 C 98.03 52.44 99.54 50.93 101.39 50.93 C 103.23 50.93 104.74 52.44 104.74 54.28 L 104.74 155.01 C 104.74 177.49 123.03 195.78 145.51 195.78 L 206.14 195.78 L 206.14 173.07 Z M 152.36 173.07" fill="#70C175"/>`;

// apple-icon.png: the mark (its 223-unit box drawn at 74% of the side, so the mark itself spans about
// two thirds of it), centred on #1A1919.
const SIDE = 180, MARK_PX = Math.round(SIDE * 0.74);
const apple = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}" viewBox="0 0 ${SIDE} ${SIDE}">
  <rect width="${SIDE}" height="${SIDE}" fill="#1A1919"/>
  <g transform="translate(${(SIDE - MARK_PX) / 2} ${(SIDE - MARK_PX) / 2}) scale(${MARK_PX / 223})">${MARK}</g>
</svg>`;
writeFileSync("src/app/apple-icon.png", await sharp(Buffer.from(apple)).png({ compressionLevel: 9 }).toBuffer());

// The portals' icons: the mark inside the middle circle (80% of the side) that Android always keeps.
for (const side of [192, 512]) {
  const px = side * 0.7, at = (side - px) / 2;
  const png = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}"><rect width="${side}" height="${side}" fill="#1A1919"/><g transform="translate(${at} ${at}) scale(${px / 223})">${MARK}</g></svg>`)).png({ compressionLevel: 9 }).toBuffer();
  for (const portal of ["vendors", "volunteers"]) writeFileSync(`../${portal}/static/icon-${side}.png`, png);
}

// favicon.ico: an ICO file whose images are PNGs (every browser since 2007 reads them).
const sizes = [16, 32, 48];
const pngs = await Promise.all(sizes.map((s) => sharp("src/app/icon.png").resize(s, s, { kernel: "lanczos3" }).png({ compressionLevel: 9 }).toBuffer()));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(0, 0); // reserved
head.writeUInt16LE(1, 2); // 1 = icon
head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
sizes.forEach((s, i) => {
  const e = 6 + 16 * i;
  head.writeUInt8(s, e); // width (0 would mean 256)
  head.writeUInt8(s, e + 1); // height
  head.writeUInt8(0, e + 2); // no palette
  head.writeUInt8(0, e + 3); // reserved
  head.writeUInt16LE(1, e + 4); // colour planes
  head.writeUInt16LE(32, e + 6); // bits per pixel
  head.writeUInt32LE(pngs[i].length, e + 8);
  head.writeUInt32LE(offset, e + 12);
  offset += pngs[i].length;
});
writeFileSync("src/app/favicon.ico", Buffer.concat([head, ...pngs]));
console.log("src/app/apple-icon.png, src/app/favicon.ico and the portals' icons written");
