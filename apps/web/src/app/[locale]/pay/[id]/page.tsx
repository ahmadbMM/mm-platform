import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/seo";
import { notFound } from "next/navigation";
import PageShell from "@/components/site/PageShell";
import { Link } from "@/i18n/navigation";
import PayScreen from "@/components/pay/PayScreen";
import PayChecking from "@/components/pay/PayChecking";
import PayMarks from "@/components/pay/PayMarks";
import { T } from "@/components/pay/Pay.text";
import "@/components/experiences/experiences.css";
import "@/components/experiences/booking-flow.css";
import "@/components/pay/pay.css";
import { siteSchema } from "@/content/pages/site";
import { asLocale, resolvePage } from "@/lib/content";
import { pageState } from "@/lib/page-state";
import { askAgain } from "@/lib/pay/checking";
import { MOYASAR_FORM_CSS, MOYASAR_FORM_CSS_SRI, MOYASAR_FORM_JS, MOYASAR_FORM_JS_SRI, payEnv, payMode, payReady } from "@/lib/pay/config";
import { sar } from "@/lib/pay/money";
import { holdsGiftCard, readPay, type PayView } from "@/lib/pay/server";
import { paySettings } from "@/lib/pay/settings";
import { serverL, serverLocalize } from "@/i18n/dicts";
import { fill } from "@/i18n/tx";
import { POLICY } from "@/lib/store-policy";
import { storeEnv } from "@/lib/store-api";
import { tabbyBuyerOk, tabbyKeys, tabbyRefusal } from "@/lib/pay/tabby";
import { storeSwitches } from "@/lib/store-settings";
import { T as W } from "@/components/store/w4.text";
import { T as SX6 } from "@/components/experiences/sx-B6.text";
import XpPaid from "@/components/experiences/XpPaid";
import { refundLine, shortDay } from "@/lib/sx-b6";
import { riyadhClock } from "@/lib/workshop-days";
import { paidWithOf } from "@/lib/store-order";

// micromobility.sa/pay/<id>: the one page that takes a payment, whatever it pays (a store order, ride
// bookings, lockers, a wallet top-up, a workshop job; rentals 20261110150000 payments). Its address is the
// payment's own id, which nobody can guess; it shows what is paid, the total the database wrote, the hold's
// time left, the refund policy before the Pay button (Saudi E-Commerce Law art. 7), and Moyasar's form.
// Paid, it says so with the receipt number and where to go next; a store order goes to its order page.
// A store order (store build 2026-11-15) states the store's one return sentence (X03, L07) with the Returns page beside it
// (open whatever the switches say), lists what a discount and a gift card took, and may be paid in 4 with Tabby (F84)
// while staff switch it on and the Worker holds Tabby's keys: Tabby is then asked about this buyer and amount as the page
// opens, and its answer streams into its tile (never waited for here: the card form does not wait on Tabby).
export const dynamic = "force-dynamic";
// the tab's title in the visitor's language, as the cart and the checkout have it (never indexed)
export async function generateMetadata({ params }: { params: Promise<{ locale: string; id: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: `${serverLocalize(T, locale).title} · ${SITE_NAME}`, robots: { index: false, follow: false } };
}

const S = (v: unknown) => (typeof v === "string" ? v : "");
export default async function PayPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale, id } = await params;
  const q = await searchParams;
  const L = asLocale(locale);
  const t = serverLocalize(T, locale);
  const w = serverLocalize(W, locale);
  const [{ content, previewing, hidden }, v] = await Promise.all([pageState(), readPay(id)]);
  const site = resolvePage(siteSchema, content, L);
  // Back from the bank or Tabby with the outcome not known yet: said in the form's place, whatever became of our payment
  // meanwhile. One that ran out or was cancelled read "Nothing was charged" to a rider who may have paid (review of 2026-12-25).
  const again = askAgain(id.toLowerCase(), q.checking, q.by);
  // Our payment could not be read, the database still out: that rider, perhaps charged, still reads that it is being
  // confirmed, and any other is asked to try again. "Page not found" is for a payment that does not exist.
  if (v === "unread") {
    const tx = serverL(locale);
    return (
      <PageShell locale={locale} site={site} preview={previewing} hidden={hidden}>
        <div className="xs bk py">
          <div className="py-done">
            <h1 className="bk-title">{again ? t.title : tx("Something went wrong", "حدث خطأ ما")}</h1>
            {again ? <PayChecking again={again} /> : (
              <>
                <p className="bk-sub" role="alert">{tx("Please try again in a moment.", "يرجى المحاولة مرة أخرى بعد قليل.")}</p>
                {/* this page once more, with what its address says (?tried=1 ...) */}
                <a className="bk-btn2" href="">{tx("Try again", "حاول مرة أخرى")}</a>
              </>
            )}
          </div>
        </div>
      </PageShell>
    );
  }
  if (!v) notFound();
  const env = payEnv();
  const s = paySettings(content);
  const kind = v.kind;
  const open = v.status === "initiated" && payReady(env) && s.enabled;
  const s6 = serverLocalize(SX6, locale);
  // EF14 (2026-11-18): a ride's refund rule said with its last day, as the review said it ("Cancel by Fri 20 Nov for a
  // full refund..."); booked after that day, the rule as before. A gift or a pack (kind xp) states none here: their terms
  // are the Terms page's, linked from the agreement.
  const firstRide = (v.rides ?? []).map((r) => String(r.date ?? "").slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()[0];
  const rl = kind === "booking" && firstRide ? refundLine(firstRide, riyadhClock(new Date()).slice(0, 10), s.refundDays) : null;
  const policy = kind === "booking"
    ? (rl && "until" in rl ? s6.refundBy(shortDay(rl.until, locale))
      : s.refundDays > 1 ? fill(t.policy.bookingDays, s.refundDays) : s.refundDays === 0 ? t.policy.bookingSameDay : t.policy.booking)
    : kind === "order" ? serverLocalize(POLICY, locale).returnSentence : kind === "xp" ? null : t.policy[kind];
  // The policy's link: a store order's is the Returns page, which answers whatever the switches say; the Terms are left
  // out while staff have that page switched off (a closed page sends the payer away from this one while the hold runs).
  const policyHref = kind === "order" ? "/returns" : (hidden.includes("terms") ? null : "/terms");
  // a ride paid goes back to Experiences' own confirmation with its tickets (EM09-B, 2026-11-18: /experiences?paid=)
  const next: Record<PayView["kind"], string> = {
    booking: `/experiences?paid=${v.id}#book`, order: v.order_no && v.order_key ? `/store/order/${v.order_no}?k=${v.order_key}` : "/store",
    locker: "/lockers", topup: "/account", workshop: "/workshop", xp: "/experiences",
  };
  // Start again on a store order: the cart was emptied when the order was placed, so its own page, which puts the items
  // back (PutBack), not the empty cart (bug hunt 2026-11-11)
  const orderAgain = v.order_no && v.order_key ? next.order : "/store/cart";

  // a ride's day in the visitor's language, as the refund sentence under it says its day (never the database's raw value)
  const rideDay = (d: unknown) => { const iso = String(d ?? "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? shortDay(iso, locale) : S(d); };
  const lines: { k: string; v?: string }[] = [];
  for (const r of v.rides ?? []) lines.push({ k: [r.name, r.type && r.type !== "None" ? r.type : "", rideDay(r.date)].filter(Boolean).join(" · ") });
  for (const i of v.items ?? []) lines.push({ k: `${i.name}${i.variant ? ` · ${i.variant}` : ""}${i.qty > 1 ? ` ×${i.qty}` : ""}`, v: sar(i.unit_price * i.qty) });
  if ((v.delivery_fee ?? 0) > 0) lines.push({ k: t.delivery, v: sar(v.delivery_fee!) });
  if ((v.discount ?? 0) > 0) lines.push({ k: w.discount, v: `− ${sar(v.discount!)}` });
  if ((v.gift_paid ?? 0) > 0) lines.push({ k: w.fromGift, v: `− ${sar(v.gift_paid!)}` });
  if ((v.wallet_paid ?? 0) > 0) lines.push({ k: t.fromWallet, v: `− ${sar(v.wallet_paid!)}` });
  for (const l of v.lockers ?? []) lines.push({ k: `${fill(t.locker, l.code)} · ${l.day}` });

  let body: React.ReactNode;
  if (v.status === "paid" || v.status === "partly_refunded") {
    const w = paidWithOf(v);
    body = (
      <div className="py-done" role="status">
        <span className="py-tick" aria-hidden="true" />
        <h1 className="bk-title">{t.paidTitle}</h1>
        {kind !== "xp" && <p className="bk-sub">{t.paidSub[kind]}</p>}
        <p className="py-paid-amt"><bdi className="tk-amt">{sar(v.amount)}</bdi></p>
        {/* part of it returned since: said with its amount, so the page matches what was kept */}
        {v.status === "partly_refunded" && Number(v.refunded) > 0 && <p className="py-meta">{t.refundedPart} <bdi className="tk-amt">{sar(Number(v.refunded))}</bdi></p>}
        {w && <p className="py-meta">{fill(t.paidWith, w)}</p>}
        {v.receipt_no != null && <p className="py-meta">{fill(t.receipt, String(v.receipt_no))}</p>}
        {/* a gift's link to send, or a pack's sessions (EF20, EF21) */}
        {kind === "xp" && <XpPaid payId={v.id} locale={locale} />}
        {kind !== "xp" && <div className="bk-foot"><Link className="bk-btn wide" href={next[kind]}>{kind === "booking" ? s6.seeTicket : t.next[kind]}</Link></div>}
      </div>
    );
  } else if (v.status === "refunded") {
    body = <div className="py-done"><h1 className="bk-title">{t.refundedTitle}</h1><p className="bk-sub">{t.refundedSub}</p><Link className="bk-btn2" href="/">{t.home}</Link></div>;
  } else if ((v.status === "expired" || v.status === "cancelled") && !again) {
    body = (
      <div className="py-done">
        <h1 className="bk-title">{v.status === "expired" ? t.expiredTitle : t.cancelledTitle}</h1>
        <p className="bk-sub">{t.expiredSub}</p>
        <Link className="bk-btn wide" href={kind === "order" ? orderAgain : kind === "locker" ? "/lockers" : kind === "booking" || kind === "xp" ? "/experiences" : "/"}>{t.startAgain}</Link>
      </div>
    );
  } else {
    // The hold's time left by this server's clock, never the phone's: the page counts down from it, so a phone clock
    // set wrong neither ends the hold early nor keeps the form up after it.
    const leftMs = Date.parse(v.expires_at) - new Date().getTime();
    // Who is paid and where (the card schemes ask for the merchant's name and country on the screen that takes the
    // card, not behind a link): the registered name staff keep in Website > Whole site > Legal line.
    const merchant = S(site.legal?.legalName) || "Micromobility Company Ltd.";
    body = (
      <>
        <h1 className="py-title">{t.title}</h1>
        <div className="py-grid">
          <section className="py-sum" aria-labelledby="py-h">
            <p className="py-kind">{kind === "xp" ? s6.xpKind : t.kinds[kind]}</p>
            <h2 id="py-h" className="py-desc">{v.description}</h2>
            {lines.length > 0 && (
              <ul className="py-lines">
                {lines.map((l, i) => <li key={i}><span>{l.k}</span>{l.v && <bdi className="tk-amt">{l.v}</bdi>}</li>)}
              </ul>
            )}
            <p className="py-total"><span>{t.total}</span><bdi className="tk-amt">{sar(v.amount)}</bdi></p>
            <p className="py-vat">{t.vat}</p>
            {policy && (
              <p className="py-policy">{policy}{policyHref && <> <a href={policyHref}>{kind === "order" ? t.returns : t.terms}</a></>}</p>
            )}
            <PayMarks label={t.methods} />
            <p className="py-merchant">
              <span className="py-merchant-mark" aria-hidden="true">
                <svg viewBox="0 0 223 223" width="20" height="20"><path d="M27.5 189 V49.75 A14.75 14.75 0 0 1 57 49.75 V170.25 A14.75 14.75 0 0 0 86.5 170.25 V49.75 A14.75 14.75 0 0 1 116 49.75 V165 A24 24 0 0 0 140 189 H195" fill="none" stroke="currentColor" strokeWidth="23.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
              <span><b>{merchant}</b><span>{t.where}</span></span></p>
          </section>
          <section className="py-pay" aria-label={t.title}>
            {again ? (
              <PayChecking again={again} />
            ) : open ? (
              <PayScreen locale={locale} publishableKey={env.MOYASAR_PUBLISHABLE_KEY!} testMode={payMode(env) === "test"} formJs={MOYASAR_FORM_JS} formCss={MOYASAR_FORM_CSS} formJsSri={MOYASAR_FORM_JS_SRI} formCssSri={MOYASAR_FORM_CSS_SRI}
                pay={{ id: v.id, kind, ref: v.ref, amount: v.amount, description: v.description, hold: v.hold, leftMs: Number.isFinite(leftMs) ? leftMs : 0 }}
                declined={q.tried ? v.message : null} tried={!!q.tried} againHref={kind === "order" ? orderAgain : null}
                termsHref={hidden.includes("terms") ? null : "/terms"} applePay={!!env.APPLE_PAY_DOMAIN_FILE}
                tabby={kind === "order" && !holdsGiftCard(v) && storeSwitches(content).tabby && tabbyKeys(storeEnv()) && tabbyBuyerOk(v) ? tabbyRefusal(v, locale, storeEnv()) : null}
                tabbyBack={q.tabby === "cancel" || q.tabby === "fail" ? q.tabby : null} />
            ) : (
              <p className="py-msg" role="status">{t.notOpen}</p>
            )}
          </section>
        </div>
      </>
    );
  }

  return (
    <PageShell locale={locale} site={site} preview={previewing} hidden={hidden}>
      <div className="xs bk py">{body}</div>
    </PageShell>
  );
}
