import qrcode from "qrcode-generator";
import QrCanvas from "@/components/booking/QrCanvas";
import QrTap from "@/components/booking/QrTap";
import { QR_DARK } from "@/lib/qr-paint";
import { cardFacts, type MemberCard as Card } from "@/lib/member-card";
import type { AccWords } from "./AccountMenu.words";
import { memberCardWords } from "./MemberCard.words";
import MemberCardActs from "./MemberCardActs";

// The member card at the top of My Account (the user, 2027-01-01; the booking app's own, and what its Wallet pass says): the
// name, the logo, the code the desk scans, and the level, title, month joined and next ride, in
// the forest green with the mark large behind it. Active Community members only: no other account has one. The code is the
// card's own and never changes until it is replaced, so it carries no moving line, unlike a ticket's (Qr.tsx).
export default function MemberCard({ card, locale, w, at, read, apple }: { card: Card; locale: string; w: AccWords; /** When it was read, as said. */ at: string; read: number; /** The request came from an Apple device. */ apple: boolean }) {
  const mw = memberCardWords(locale);
  const facts = cardFacts(card, mw, locale);
  const qr = qrcode(0, "M");
  qr.addData(card.code);
  qr.make();
  const n = qr.getModuleCount(), m = n / 20;
  let d = "", bits = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const dark = qr.isDark(r, c);
    bits += dark ? "1" : "0";
    if (dark) d += `M${c} ${r}h1v1h-1z`;
  }
  return (
    <section className="acm-mc" aria-label={mw.title}>
      <div className="mc-card">
        <img className="mc-mark" src="/site/logo-mark.webp" alt="" aria-hidden="true" width={205} height={184} decoding="async" />
        <div className="mc-top">
          <img className="mc-logo" src="/site/logo.webp" alt="MicroMobility" width={246} height={352} decoding="async" />
          <span className="mc-kind">{mw.member}</span>
          <QrTap label={mw.code}>
            <svg role="img" aria-label={mw.code} width={96} height={96} viewBox={`${-m} ${-m} ${n + 2 * m} ${n + 2 * m}`} shapeRendering="crispEdges">
              <rect x={-m} y={-m} width={n + 2 * m} height={n + 2 * m} fill="#fff" />
              <path d={d} fill={QR_DARK} />
            </svg>
            <QrCanvas n={n} bits={bits} label={mw.code} />
          </QrTap>
        </div>
        <strong className="mc-name"><bdi>{card.name}</bdi></strong>
        <dl className="mc-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><bdi>{v}</bdi></dd></div>)}</dl>
      </div>
      <MemberCardActs apple={apple} t={{ replace: mw.replace, ask: mw.ask, askText: mw.askText, yes: mw.yes, done: mw.done, many: mw.many, cancel: w.cancel, busy: w.errBusy, conn: w.errConn }}
        keep={{ code: card.code, name: card.name, kind: mw.member, label: mw.code, facts, until: card.next?.date ?? null, none: mw.none }} of={{ locale, heading: mw.title, at, read }} />
    </section>
  );
}
