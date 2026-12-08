// A time, a time range, a code or a phone number inside a sentence (the booking app's _ltrH, UX round 2026-12-08): it reads
// left to right inside an Arabic or Urdu line, so a range "6:00 - 6:30" never comes out end first. One that carries
// Arabic-script letters (the ص/م marks, Urdu's day parts) takes its own direction instead, or a mark would jump across
// its number. The browser's translator leaves it alone.
const RTL_LETTERS = /[֐-ࣿ]/;

/** The direction a value keeps inside a line: "ltr", or none when it has right-to-left letters of its own. */
export const ltrDir = (v: string | null | undefined): "ltr" | undefined => (v && RTL_LETTERS.test(v) ? undefined : "ltr");

export default function Ltr({ children, className }: { children: string | null | undefined; className?: string }) {
  return <bdi dir={ltrDir(children)} translate="no" className={className}>{children}</bdi>;
}
