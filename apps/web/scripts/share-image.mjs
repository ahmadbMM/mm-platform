// Builds public/site/og.jpg, the picture a shared link to the site shows when a page has none of
// its own (WhatsApp, X, iMessage...): 1200 x 630, the Corniche rider beside the brand mark.
// Run from apps/web: node scripts/share-image.mjs
import sharp from "sharp";

const W = 1200, H = 630, PANEL = 560;
const photo = await sharp("public/site/home/entry-riders.jpg")
  .extract({ left: 440, top: 330, width: 891, height: 877 })
  .resize(W - PANEL + 40, H, { fit: "cover" })
  .toBuffer();

// The official mark, from the brand's own vector file (the owner, 2026-12-30: "it must be the same shape"); never redraw it.
const mark = `<path d="M 152.36 173.07 C 138.62 173.07 127.45 161.9 127.45 148.17 L 127.45 54.28 C 127.45 39.91 115.76 28.22 101.39 28.22 C 87.02 28.22 75.33 39.91 75.33 54.28 L 75.33 169.72 C 75.33 171.57 73.83 173.07 71.98 173.07 C 70.13 173.07 68.62 171.57 68.62 169.72 L 68.62 54.28 C 68.62 39.91 56.93 28.22 42.57 28.22 C 28.2 28.22 16.51 39.91 16.51 54.28 L 16.51 195.78 L 39.21 195.78 L 39.21 54.28 C 39.21 52.44 40.72 50.93 42.57 50.93 C 44.41 50.93 45.92 52.44 45.92 54.28 L 45.92 169.72 C 45.92 184.09 57.61 195.78 71.98 195.78 C 86.34 195.78 98.03 184.09 98.03 169.72 L 98.03 54.28 C 98.03 52.44 99.54 50.93 101.39 50.93 C 103.23 50.93 104.74 52.44 104.74 54.28 L 104.74 155.01 C 104.74 177.49 123.03 195.78 145.51 195.78 L 206.14 195.78 L 206.14 173.07 Z M 152.36 173.07" fill="#03FF89"/>`;
const panel = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs><linearGradient id="fade" x1="0" x2="1"><stop offset="0" stop-color="#1A1919"/><stop offset="1" stop-color="#1A1919" stop-opacity="0"/></linearGradient></defs>
  <rect x="0" y="0" width="${PANEL}" height="${H}" fill="#1A1919"/>
  <rect x="${PANEL}" y="0" width="120" height="${H}" fill="url(#fade)"/>
  <g transform="translate(64 78) scale(0.52)">${mark}</g>
  <text x="68" y="300" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="700" font-size="64" fill="#FFFFFF" letter-spacing="-1">MicroMobility</text>
  <text x="70" y="360" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="28" fill="#B9C0BA">Bikes · Experiences · Community</text>
  <text x="70" y="402" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="28" fill="#B9C0BA">Jeddah, Saudi Arabia</text>
  <text x="70" y="468" font-family="Geeza Pro, Noto Sans Arabic, sans-serif" font-size="34" font-weight="700" fill="#03FF89">مايكروموبيليتي · جدة</text>
  <text x="70" y="572" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="700" font-size="24" fill="#03FF89" letter-spacing="1">micromobility.sa</text>
</svg>`;

await sharp({ create: { width: W, height: H, channels: 3, background: "#1A1919" } })
  .composite([{ input: photo, left: PANEL - 40, top: 0 }, { input: Buffer.from(panel), left: 0, top: 0 }])
  .jpeg({ quality: 82, mozjpeg: true })
  .toFile("public/site/og.jpg");
console.log("wrote public/site/og.jpg");
