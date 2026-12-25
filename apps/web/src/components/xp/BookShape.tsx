import { Sk } from "@/components/site/Sk";

/** The booking steps' shape: where the rider is among them, the step's boxes, its button, and from 900px the summary beside
 *  them. Drawn twice in a row, so nothing jumps between: by the page while the server reads the date and the account
 *  (site/Skeleton.tsx BookSkeleton), then by the steps themselves while the browser reads the account (BookingFlow). */
export default function BookShape() {
  return (
    <div className="mm-sk-book" aria-hidden="true">
      <div className="mm-sk-col">
        <div className="mm-sk-row apart"><Sk w={110} h={12} /><Sk w={76} h={12} /></div><Sk h={6} />
        <Sk w="54%" h={28} /><Sk w="72%" />
        <div className="mm-sk-card big mm-sk-list">{Array.from({ length: 4 }, (_, i) => <div key={i} className="mm-sk-row"><Sk w={24} h={24} /><Sk kind="grow" /><Sk w={64} /></div>)}</div>
        <Sk h={52} kind="pill" />
      </div>
      <aside className="mm-sk-card big"><div className="mm-sk-col"><Sk w="50%" h={18} /><Sk w="80%" /><Sk w="64%" /><Sk h={48} kind="tile" /></div></aside>
    </div>
  );
}
