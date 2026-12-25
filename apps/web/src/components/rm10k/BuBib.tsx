import "./bib.css";
import { Ic } from "@/components/experiences/BookIcons";
import { BU_KIT_DAY, buKitParts } from "@/lib/rm10k";
import { dayWord } from "@/lib/tickets";

// The Riyadh Marathon Build Up Race's bib and kit collection (the user, 2026-12-25: "in the build up race booking card add bib
// collection point and time"; the booking app's _buBibHtml): what it is, when (with Today on the day itself), where. Its
// words are the ticket's (components/booking/tickets.text.ts buKitLabel, buKitTxt). Drawn inside a .bu-bib: on the ticket with
// Map beside its label, and on Experiences' "Your next booking", which is one link, so spans alone.
export default function BuBib({ label, txt, today, day }: { label: string; txt: string; today: string; day: { today: string; tomorrow: string } }) {
  const [place, date, hours] = buKitParts(txt), near = dayWord(BU_KIT_DAY, today);
  return (
    <>
      <span className="bu-bib-k">{label}</span>
      <span className="bu-bib-l"><Ic name="clock" size={17} /><span>{near && <><b>{day[near]}</b> · </>}<bdi>{date}</bdi> · <bdi>{hours}</bdi></span></span>
      <span className="bu-bib-l"><Ic name="pin" size={17} /><span>{place}</span></span>
    </>
  );
}
