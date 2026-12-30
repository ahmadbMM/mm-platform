import "./medal.css";
import { useId } from "react";
import { GLYPH } from "./badge-glyphs";
import { T100_LOGO_D } from "@/lib/t100-logo";

// A badge drawn as the booking app draws it (_bdgMedal): its glyph on a hexagon in one of eight
// colours; Race Ready ('special', gold into green), National Day 96 ('national', the greens) and
// Run for Her ('pink', the pinks) are drawn special (BDG_SPECIAL), a gradient with an inner ring
// and a white glyph; Victory Lap's lap ring ('vlap', 2026-10-17; black and white since 2026-10-27) too.
const COLORS = ["green", "gold", "blue", "red", "purple", "orange", "teal", "silver"];
const SPECIAL: Record<string, [[string, string, string], string]> = {
  special: [["#ffe58a", "#f0a500", "#00b86b"], "#b87d00"],
  national: [["#5fd99a", "#159a57", "#0a5c33"], "#08502c"],
  pink: [["#ffc9da", "#f2789f", "#c2416e"], "#a3325b"],
  vlap: [["#bdbdbd", "#333333", "#000000"], "#000000"], // black and white (the owner, 2026-10-27)
  defe: [["#f6c3d6", "#d782a0", "#a22b63"], "#7a1d4a"], // Rode with Defe (2026-10-18)
  volunteer: [["#8fd0ff", "#1f7ae0", "#0b3b82"], "#0a3270"], // the Volunteer badge (2026-11-05)
  farm: [["#f3c7a9", "#c9502a", "#7e2034"], "#6e2c1c"], // Farmhouse Night, peach into the venue's rust and wine (2026-11-14)
  alula: [["#f3ddbc", "#b9713f", "#6e3a1a"], "#6e3a1a"], // AlUla Trail Race Trip, the booking app's Sandstone: sand into clay into rock (2026-12-28)
  paint: [["#f5b700", "#c7362b", "#1f2a44"], "#a12a21"], // Tee Painting Workshop, the booking app's Paint Splash: sun into red and ink, a deep red rim (2026-11-24)
}; // BadgeGrid's special() lists the same colours, to frame their tiles and pop-ups to match
// The T100 races in Jeddah (redrawn 2026-12-09 as the booking app's _bdgT1, in T100's own look): a navy medal on a navy
// ribbon, rimmed in T100's aqua (the Sprint cyan, the run silver), the identity's heart-rate lines along its foot, three speed dashes
// and T100's own logo (lib/t100-logo.ts). One medal per race it has since 2026-12-30 (the 100km, the Sprint, the 5 km and 1 km
// runs; T50 and T25 were never races): the Sprint and the run say so under the logo, the run with one dash, its one leg.
// [the word under the logo, [rim gradient], accent, its dashes]
const T1: Record<string, [string, [string, string], string, 1 | 3]> = {
  t100: ["", ["#00ffca", "#00ffff"], "#00ffca", 3],
  t100_sprint: ["SPRINT", ["#00ffff", "#7fdfff"], "#00ffff", 3],
  t100_run: ["RUN", ["#dfe5f2", "#bfc6da"], "#bfc6da", 1],
};
let T1_LINES = "";
for (let i = 0; i < 19; i++) T1_LINES += `M${6.5 + i * 1.5} ${(39 - (2.2 + 6.2 * Math.abs(Math.sin(i * 0.61) * Math.sin(i * 0.23 + 1)))).toFixed(1)}V39`;
// A finisher's medal on a ribbon (the booking app's _bdgRace), the race's name struck on it, gold / silver / bronze
// whatever the badge's colour. [text, [gradient], rim, ink]
const RACE: Record<string, [string, [string, string, string], string, string, [string, string]?, 1?]> = {
  // Ironman 70.3 and 140.6 (the booking app, 2026-11-13: "add a new half iron man and full iron man badges", then "ironman 70.3
  // ironman 140.6"): the same medal on a red ribbon (the fifth item, else the T100 blue), 70.3 in silver and 140.6 in gold.
  // The sixth draws the IRONMAN M-Dot in its red over the race's total distance in miles (the same day: "change the design to
  // include the ironman logos with the total distance of the race besides it or under it")
  ironman_703: ["70.3", ["#fff", "#cfd5de", "#858f9e"], "#636b78", "#323946", ["#c8202f", "#8a141e"], 1],
  ironman_1406: ["140.6", ["#fff3b8", "#f3c431", "#b07c00"], "#7d5800", "#5c3f00", ["#c8202f", "#8a141e"], 1],
  // The KAUST Triathlon (the booking app, 2026-11-22; staff give it to those who finished): the medal in the race poster's sky
  // blue, KAUST struck on it, on a ribbon in the sea's two blues
  kaust_triathlon: ["KAUST", ["#eaf4fc", "#5aa9e6", "#1d5fa8"], "#123f73", "#0d2f57", ["#0e959a", "#1565b4"]],
  // Its visitors (the booking app, 2026-12-01: "one for participants who finish the race and one for visitors"; staff give it):
  // the same medal in the Red Sea's teal on a ribbon in the beach's sand
  kaust_tri_vis: ["KAUST", ["#e6faf8", "#3cc6bd", "#0e7f80"], "#0b5c5d", "#07403f", ["#e2bd7f", "#b98b45"]],
  // Summer Splash Jeddah 2026 (the booking app, 2026-12-08; given when staff link a finisher's result): SPLASH struck on the
  // medal in summer-sea blues, on a sunny orange ribbon
  summer_splash: ["SPLASH", ["#e9fbff", "#4fd0f0", "#0a7fc2"], "#0b5f8f", "#07466b", ["#ffb21e", "#ff6a3d"]],
  // Longest Ride Gold, Silver and Bronze (the booking app, 2026-11-27, the distance leaderboards): the place struck on the
  // medal in gold, silver and bronze, on the brand green ribbon
  lr1: ["#1", ["#fff3b8", "#f3c431", "#b07c00"], "#7d5800", "#5c3f00", ["#03c46a", "#027a43"]],
  lr2: ["#2", ["#fff", "#cfd5de", "#858f9e"], "#636b78", "#323946", ["#03c46a", "#027a43"]],
  lr3: ["#3", ["#ffd9b5", "#dc8d4c", "#93501d"], "#713b12", "#4d2408", ["#03c46a", "#027a43"]],
};
// The M-Dot (the booking app's BDG_MDOT): the IRONMAN mark's block M with the dot over it, centred on x 0, 35.4 wide and 49 tall
const MDOT = "M-8.58 8.57a8.58 8.58 0 1 0 17.16 0a8.58 8.58 0 1 0-17.16 0zM-17.72 18.97H17.72V48.93H7.17V37.8L3.22 48.93H-3.22L-7.17 37.8V48.93H-17.72z";

export default function Medal({ icon, color, className = "" }: { icon: string; color: string; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const g = GLYPH[icon] ?? GLYPH.medal, sp = SPECIAL[color], race = RACE[icon], t1 = T1[icon];
  if (t1) {
    const w = t1[0], a = t1[2];
    return (
      <svg className={`bdg-m bdg-race bdg-t1 ${className}`} viewBox="0 0 40 40" aria-hidden="true">
        <defs>
          <linearGradient id={`bdg${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={t1[1][0]} /><stop offset="1" stopColor={t1[1][1]} /></linearGradient>
          <linearGradient id={`bdg${id}f`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#0b3a70" /><stop offset=".55" stopColor="#05274f" /><stop offset="1" stopColor="#02162d" /></linearGradient>
          <clipPath id={`bdg${id}c`}><circle cx="20" cy="24.8" r="12.9" /></clipPath>
        </defs>
        <path fill="#05274f" d="M9 .8h7.4l6.4 12.6h-7.4z" />
        <path fill="#02162d" d="M31 .8h-7.4l-6.4 12.6h7.4z" />
        <path stroke={a} strokeWidth="1" fill="none" d="M12.7.8l6.4 12.6M27.3.8l-6.4 12.6" />
        <circle cx="20" cy="24.8" r="14.1" fill={`url(#bdg${id}f)`} stroke={`url(#bdg${id})`} strokeWidth="1.7" />
        <path clipPath={`url(#bdg${id}c)`} d={T1_LINES} fill="none" stroke={a} strokeOpacity=".6" strokeWidth=".7" />
        <path d={t1[3] > 1 ? "M14.6 17.6h2.6M18.7 17.6h2.6M22.8 17.6h2.6" : "M17.2 17.6h5.6"} fill="none" stroke={a} strokeWidth="1.3" strokeLinecap="round" />
        <path className="bdg-t1l" transform={w ? "translate(12.4 20.3) scale(.076)" : "translate(9 22.6) scale(.11)"} fill="#fff" d={T100_LOGO_D} />
        {w && <text className="bdg-rt bdg-t1t" x="20" y="30.4" fill={a} textAnchor="middle" fontSize={w.length > 3 ? 5.6 : 7} textLength={w.length > 3 ? 20 : 13.5} lengthAdjust="spacingAndGlyphs">{w}</text>}
        <path d="M9.4 21.6a11.2 11.2 0 0 1 7.2-7.8" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1.1" strokeLinecap="round" />
      </svg>
    );
  }
  // The Riyadh Marathon Build Up Race in Jeddah (the booking app's _bdgStamp; a medal 2026-12-24, redrawn 2026-12-25 when the
  // user picked the finisher stamp out of six drawings): a round stamp in the race's orange and charcoal, the race's name
  // running round the ring (turned so the name sits over the top), 10K in the middle over FINISHER
  if (icon === "rm10k") {
    return (
      <svg className={`bdg-m bdg-race bdg-stamp ${className}`} viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="18.4" fill="#fff" stroke="#ff5e00" strokeWidth="1.1" />
        <circle cx="20" cy="20" r="12.4" fill="none" stroke="#ff5e00" strokeWidth=".5" />
        <path id={`bdg${id}`} d="M5.9 20a14.1 14.1 0 1 1 28.2 0a14.1 14.1 0 1 1-28.2 0" fill="none" />
        <text className="bdg-rt" x="20" y="22.7" fill="#ff5e00" textAnchor="middle" fontSize="10.5" textLength="14.5" lengthAdjust="spacingAndGlyphs">10K</text>
        <text className="bdg-rt" transform="rotate(-25 20 20)" fontSize="3.2" fill="#33312f"><textPath href={`#bdg${id}`} textLength="86.5" lengthAdjust="spacing">{"RIYADH MARATHON BUILD UP RACE \u2022 JEDDAH 2026 \u2022"}</textPath></text>
        <text className="bdg-rt" x="20" y="27" fill="#33312f" textAnchor="middle" fontSize="2.5" textLength="10.5" lengthAdjust="spacing">FINISHER</text>
      </svg>
    );
  }
  // Rode the ALVAS TT Bike (the booking app's _bdgTt, 2026-12-30): the time-trial bike, its disc wheel behind, the tri-spoke in
  // front and the aero bars, on a medal in the bike's colour-shift finish with ALVAS TT under it. No <g>, as the van.
  if (icon === "alvas_tt") {
    const line = (w: string, d: string) => <path fill="none" stroke="#fff" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" d={d} />;
    return (
      <svg className={`bdg-m bdg-tt ${className}`} viewBox="0 0 40 40" aria-hidden="true">
        <defs><linearGradient id={`bdg${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c58bff" /><stop offset=".45" stopColor="#3f5bdc" /><stop offset="1" stopColor="#0aa58f" /></linearGradient></defs>
        <path fill={`url(#bdg${id})`} stroke="#1d2a78" strokeWidth="1.6" strokeLinejoin="round" d="M20 2.2 35.4 11.1v17.8L20 37.8 4.6 28.9V11.1z" />
        <path fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth=".7" strokeLinejoin="round" d="M20 4.4 33.5 12.2v15.6L20 35.6 6.5 27.8V12.2z" />
        <circle cx="13" cy="20.4" r="4.7" fill="#11131f" stroke="#fff" strokeWidth=".8" />
        <circle cx="13" cy="20.4" r="2.9" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth=".4" />
        <circle cx="27.4" cy="20.4" r="4.7" fill="none" stroke="#fff" strokeWidth="1.3" />
        {line("1.3", "M27.4 20.4V16.2M27.4 20.4l3.6 2.1M27.4 20.4l-3.6 2.1")}
        {line("1.7", "M13 20.4l5.9.7 5.4-7.3-7.5.6zM16.2 11.8l2.7 9.3M24.2 12.9l3.2 7.5")}
        {line("1.1", "M14.2 11.5h4M24.2 12.9l1-1.9h4.2l.8-.8M24.6 13.4h3")}
        <circle cx="18.9" cy="21.1" r="1.3" fill="#11131f" stroke="#fff" strokeWidth=".7" />
        <text x="20" y="30.7" fill="#fff" textAnchor="middle" style={{ fontFamily: "'Barlow Condensed','Arial Narrow',sans-serif", fontWeight: 800 }} fontSize="3.9" textLength="13.4" lengthAdjust="spacingAndGlyphs">ALVAS TT</text>
      </svg>
    );
  }
  // Drove the MicroVan (the booking app's _bdgVan, 2026-12-30: "i want the badge to have the van in it"): the van as it is,
  // black, the green M running into its stripe, "micro mobility" in white on the panel and the green dots behind it, on a
  // green medal with MICROVAN under it. Every fill is written on its shape (no <g>: .bdg-m g would paint it one colour).
  if (icon === "microvan") {
    const face = { fontFamily: "'Barlow Condensed','Arial Narrow',sans-serif", fontWeight: 800 } as const;
    const wheel = (x: number) => (
      <>
        <circle cx={x} cy="22.9" r="2.7" fill="#0b0b0b" stroke="#161616" strokeWidth=".9" />
        <circle cx={x} cy="22.9" r="1.4" fill="#d9dfe3" />
        <circle cx={x} cy="22.9" r=".45" fill="#5d646a" />
      </>
    );
    return (
      <svg className={`bdg-m bdg-van ${className}`} viewBox="0 0 40 40" aria-hidden="true">
        <defs><linearGradient id={`bdg${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8dfcc6" /><stop offset=".45" stopColor="#12d481" /><stop offset="1" stopColor="#067a4a" /></linearGradient></defs>
        <path fill={`url(#bdg${id})`} stroke="#055c38" strokeWidth="1.6" strokeLinejoin="round" d="M20 2.2 35.4 11.1v17.8L20 37.8 4.6 28.9V11.1z" />
        <path fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth=".7" strokeLinejoin="round" d="M20 4.4 33.5 12.2v15.6L20 35.6 6.5 27.8V12.2z" />
        <ellipse cx="20.2" cy="25.5" rx="12.6" ry=".8" fill="#03301d" fillOpacity=".35" />
        <path fill="#161616" d="M7.2 22.6V20.1Q7.2 18.8 8.4 18.4L12 17.1 15.3 13.6Q16 12.8 17.1 12.8H31.7Q33.1 12.8 33.1 14.2V22.6z" />
        <path fill="#b5ccd8" d="M16.7 14H20.3V17.2H13.6z" />
        <path fill="#fff" fillOpacity=".55" d="M16.9 14h1.1L15.6 17.2h-1.4z" />
        <path fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth=".3" d="M21 13.8V22.1M27.2 13.8v6" />
        <path fill="#f1fff7" d="M7.3 20.1c.1-.8.7-1.2 2.2-1.6v.9c-1 .2-1.7.5-2.2 1z" />
        <path fill="#ff5a5f" d="M32.5 15.4h.6V18h-.6z" />
        <path fill="none" stroke="#19f08f" strokeWidth=".95" strokeLinecap="round" strokeLinejoin="round" d="M15.5 21.4v-2.3a.95.95 0 0 1 1.9 0v2.3M17.4 19.1a.95.95 0 0 1 1.9 0v1.4a.9.9 0 0 0 .9.9h4.3" />
        <text x="24.9" y="16.3" fill="#fff" textAnchor="middle" style={face} fontSize="2.2" textLength="4.4" lengthAdjust="spacingAndGlyphs">micro</text>
        <text x="24.9" y="18.3" fill="#c9cfcc" textAnchor="middle" style={face} fontSize="2.2" textLength="6.2" lengthAdjust="spacingAndGlyphs">mobility</text>
        <path fill="#19f08f" d="M28.6 15.8h.55v.55h-.55zm.9 0h.55v.55h-.55zm.9 0h.55v.55h-.55zm.9 0h.55v.55h-.55z" />
        {wheel(12)}{wheel(27.8)}
        <text x="20" y="31.2" fill="#fff" textAnchor="middle" style={face} fontSize="3.7" textLength="13.6" lengthAdjust="spacingAndGlyphs">MICROVAN</text>
      </svg>
    );
  }
  if (race) {
    const m = !!race[5], n = race[0].length, w = m ? (n > 4 ? 15 : 11.8) : n > 4 ? 21 : n > 3 ? 20.5 : 15.5, rb = race[4] ?? ["#1e4f96", "#153a70"];
    const tx = (y: number, fill: string, op?: number) => (
      <text className="bdg-rt" x="20" y={y} fill={fill} fillOpacity={op} textAnchor="middle" fontSize={m ? 7.6 : n > 4 ? 10 : 11} textLength={w} lengthAdjust="spacingAndGlyphs">{race[0]}</text>
    );
    const lg = (y: number, fill: string, op?: number) => <path transform={`translate(20 ${y}) scale(.23)`} fill={fill} fillOpacity={op} d={MDOT} />;
    return (
      <svg className={`bdg-m bdg-race ${className}`} viewBox="0 0 40 40" aria-hidden="true">
        <defs><linearGradient id={`bdg${id}`} x1="0" y1="0" x2="1" y2="1">{race[1].map((c, i) => <stop key={i} offset={i / 2} stopColor={c} />)}</linearGradient></defs>
        <path fill={rb[0]} d="M9 .8h7.4l6.4 12.6h-7.4z" />
        <path fill={rb[1]} d="M31 .8h-7.4l-6.4 12.6h7.4z" />
        <path stroke="#fff" strokeOpacity=".55" strokeWidth=".9" fill="none" d="M12.7.8l6.4 12.6M27.3.8l-6.4 12.6" />
        <circle cx="20" cy="24.8" r="14.2" fill={`url(#bdg${id})`} stroke={race[2]} strokeWidth="1.2" />
        <circle cx="20" cy="24.8" r="11.7" fill="none" stroke={race[2]} strokeOpacity=".45" strokeWidth=".8" />
        <path d="M9.6 21.4a11 11 0 0 1 7.3-7.7" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="1.3" strokeLinecap="round" />
        {m ? <>{lg(15.2, "#fff", 0.55)}{lg(14.6, "#e31837")}{tx(33.6, "#fff", 0.55)}{tx(33, race[3])}</> : <>{tx(29.1, "#fff", 0.55)}{tx(28.4, race[3])}</>}
      </svg>
    );
  }
  if (sp) {
    return (
      <svg className={`bdg-m bdg-sp ${className}`} viewBox="0 0 40 40" aria-hidden="true">
        <defs><linearGradient id={`bdg${id}`} x1="0" y1="0" x2="1" y2="1">{sp[0].map((c, i) => <stop key={i} offset={[0, 0.45, 1][i]} stopColor={c} />)}</linearGradient></defs>
        <path className="bdg-hexsp" fill={`url(#bdg${id})`} stroke={sp[1]} d="M20 2.2 35.4 11.1v17.8L20 37.8 4.6 28.9V11.1z" />
        <path className="bdg-hexin" d="M20 5.9 32.2 12.95v14.1L20 34.1 7.8 27.05v-14.1z" />
        <g transform="translate(9.4 9.4) scale(.883)" dangerouslySetInnerHTML={{ __html: g }} />
      </svg>
    );
  }
  return (
    <svg className={`bdg-m bdc-${COLORS.includes(color) ? color : "green"} ${className}`} viewBox="0 0 40 40" aria-hidden="true">
      <path className="bdg-hex" d="M20 2.2 35.4 11.1v17.8L20 37.8 4.6 28.9V11.1z" />
      <g transform="translate(7.6 7.6) scale(1.034)" dangerouslySetInnerHTML={{ __html: g }} />
    </svg>
  );
}
