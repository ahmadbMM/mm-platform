// Every browser on an iPhone or iPad is Apple's, whatever it names itself (CriOS, FxiOS, EdgiOS, OPiOS); an iPad in desktop
// mode says Macintosh, and a "Mac" with a touch screen is one (bug hunt 2026-12-09: Edge on iPad was offered Google Wallet).
// The browser asks it of itself (WalletButton); a page drawn for one rider asks it of the request (Bookings).
export const isApple = (ua: string, touch = 0) =>
  /iPhone|iPad|iPod|CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ||
  (/(Macintosh|Mac OS X)/.test(ua) && (touch > 1 || (/Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua))));
