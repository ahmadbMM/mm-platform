"use client";

import { useState } from "react";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import { MK_HOME, mkCityName, mkErrorKey } from "@/lib/market/core";
import { w1Href, w1SearchLabel, type W1Filters } from "@/lib/market/w1";
import { mkPost } from "@/lib/market/w3-client";
import { signInHref } from "@/lib/market/w3";
import MkIcon from "../MkIcon";
import { T as S, mkErrorText } from "../Market.text";
import { T as W } from "../w1.text";
import "../r2.css";
import { useMkSaved } from "./store";

// "Save this search" on a narrowed browse page (round 2, K12): the search is kept in the account (Saved), new matches
// show there as a dot, and where the account allowed notifications a push at most once a day per search (never an
// email or a text message: the database's job decides). A visitor with no account is taken to sign in and back.
//   names   the name of a sport or product type by its slug, for the search's name
export default function SaveSearch({ filters, names }: { filters: W1Filters; names: (slug: string) => string | null }) {
  const s = useLocalize(S);
  const w = useLocalize(W);
  const locale = useTxLocale();
  const saved = useMkSaved();
  const [state, setState] = useState<"" | "busy" | "done">("");
  const [err, setErr] = useState("");
  const here = w1Href(MK_HOME, filters);
  if (saved.ready && !saved.signedIn) {
    return <a className="mk-btn2 mk-r2-savesearch" href={signInHref(here)}><MkIcon name="plus" size={16} />{w.saveSearch}</a>;
  }
  async function save() {
    setState("busy");
    setErr("");
    const label = w1SearchLabel(filters, {
      cat: names, city: (k) => mkCityName(k, locale), upTo: (a) => w.upTo(`${s.sar} ${a}`), from: (a) => w.from(`${s.sar} ${a}`), all: w.allListings,
    });
    const r = await mkPost<{ search: unknown }>("/api/market/searches", { filters, label });
    if (r.ok) { setState("done"); return; }
    setState("");
    setErr(mkErrorText(s, mkErrorKey(r.error, r.detail)));
  }
  return (
    <span className="mk-r2-savesearch-wrap">
      <button type="button" className="mk-btn2 mk-r2-savesearch" onClick={() => void save()} disabled={!saved.ready || state !== ""} aria-busy={state === "busy" || undefined}>
        <MkIcon name={state === "done" ? "tick" : "plus"} size={16} />{state === "done" ? w.searchSaved : w.saveSearch}
      </button>
      {err && <span className="mk-err" role="alert">{err}</span>}
    </span>
  );
}
