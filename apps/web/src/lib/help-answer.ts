// An answer in the Help centre is plain text staff type; an https address in it reads as a link. A place on a map is said as
// "Map" (its address is a row of letters), a WhatsApp chat as its number, anything else as the address without its https://.
// Plain logic, so it can be tested; the booking app's Account > Help shows the same answers and does the same.
export type AnswerPart = { text: string } | { href: string; kind: "map" | "phone" | "web"; text: string };

const ADDRESS = /https:\/\/[^\s<>"'«»“”]+/g;
/** The number a wa.me address holds, spaced as the site writes a Saudi mobile. */
const waNumber = (digits: string) => (/^9665\d{8}$/.test(digits) ? `+966 ${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}` : `+${digits}`);

export function answerParts(answer: string): AnswerPart[] {
  const out: AnswerPart[] = [];
  let at = 0;
  for (const m of answer.matchAll(ADDRESS)) {
    const href = m[0].replace(/[.,;:!?)\]،؛؟。]+$/, ""); // the sentence's own full stop is not the address's
    let host: string, path: string;
    try { ({ hostname: host, pathname: path } = new URL(href)); } catch { continue; }
    if (m.index > at) out.push({ text: answer.slice(at, m.index) });
    at = m.index + href.length;
    const wa = host === "wa.me" ? /^\/(\d{8,15})$/.exec(path)?.[1] : undefined;
    const map = host === "maps.app.goo.gl" || host === "maps.google.com" || host === "maps.apple.com" || (/^(www\.)?google\.com$/.test(host) && path.startsWith("/maps"));
    out.push(wa ? { href, kind: "phone", text: waNumber(wa) } : map ? { href, kind: "map", text: "" } : { href, kind: "web", text: href.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "") });
  }
  if (at < answer.length) out.push({ text: answer.slice(at) });
  return out;
}

/** The answer as words alone, for a line that cannot hold a link (a search result): its addresses are left out. */
export const plainAnswer = (answer: string): string =>
  answer.replace(ADDRESS, "").replace(/[ \t]*[:：][ \t]*(?=\n|$)/g, ".").replace(/[ \t]+/g, " ").trim();
