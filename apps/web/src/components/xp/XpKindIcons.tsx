// The drawn marks a kind's page adds to the site's own (components/site/Icons.tsx, components/experiences/
// BookIcons.tsx): one monoline stroke, 1.75 on a 24 grid with round ends, as theirs are. Never a character or an emoji.
const PATHS = {
  // a map pin
  pin: <><path d="M12 21s-6.6-5.9-6.6-11.2a6.6 6.6 0 0 1 13.2 0C18.6 15.1 12 21 12 21z" /><circle cx="12" cy="9.8" r="2.4" /></>,
  // a thermometer
  temp: <><path d="M10 13.6V5.2a2 2 0 0 1 4 0v8.4a4 4 0 1 1-4 0z" /><path d="M12 9.4v6.2" /></>,
  // a calendar leaf with a plus
  calPlus: <><rect x="3.6" y="5.2" width="16.8" height="15.2" rx="2.6" /><path d="M3.6 10.1h16.8M8.2 3.2v4M15.8 3.2v4M12 12.6v5.2M9.4 15.2h5.2" /></>,
  // a chevron, pointing the way the page reads (turned round for Arabic and Urdu where it is used as "next")
  chevron: <path d="M9.4 5.4L16 12l-6.6 6.6" />,
  // a chevron pointing down: a folded row
  down: <path d="M5.4 9.4L12 16l6.6-6.6" />,
  // out of this site
  out: <path d="M13.4 5.4h5.2v5.2M18.6 5.4l-8 8M10.6 7H7.2A1.8 1.8 0 0 0 5.4 8.8v8A1.8 1.8 0 0 0 7.2 18.6h8a1.8 1.8 0 0 0 1.8-1.8v-3.4" />,
  // a route: two ends and the way between
  route: <><circle cx="6" cy="18" r="2.2" /><circle cx="18" cy="6" r="2.2" /><path d="M8.2 18H14a3.2 3.2 0 0 0 0-6.4h-4a3.2 3.2 0 0 1 0-6.4h5.8" /></>,
} as const;

export type XpkIconName = keyof typeof PATHS;

export default function XpkIcon({ name, size = 16, className = "" }: { name: XpkIconName; size?: number; className?: string }) {
  return (
    <svg className={`mm-ic xpk-ic${className ? ` ${className}` : ""}`} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{PATHS[name]}</svg>
  );
}
