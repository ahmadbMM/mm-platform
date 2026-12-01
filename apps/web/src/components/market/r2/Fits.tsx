"use client";

import { useLocalize } from "@/i18n/TxProvider";
import { w1Fits } from "@/lib/market/w1-fit";
import { T as W } from "../w1.text";
import { useMkHeight } from "./store";

// "Fits you" on a bike listing in the size of the height this browser keeps (round 2, K15): nothing for anything
// else, and nothing until the browser has said what it keeps (a page drawn on the server never says it).
export default function Fits({ category, size, className = "" }: { category: string | null | undefined; size: string | null | undefined; className?: string }) {
  const w = useLocalize(W);
  const h = useMkHeight();
  if (!w1Fits(h, category, size)) return null;
  return <span className={`mk-r2-fits${className ? ` ${className}` : ""}`}>{w.fitsYou}</span>;
}
