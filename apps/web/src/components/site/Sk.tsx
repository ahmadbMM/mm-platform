import "@/components/site/small-styles";

/** A grey block in the place of something on its way (skeleton.css, one shimmer for the whole site): its width and height as
 *  CSS lengths, a number in px. `kind`: how it is rounded, or "grow" for what is left of its row. Whatever holds it says
 *  aria-busy, or hides it from a screen reader (Skeleton.tsx). */
export function Sk({ w = "100%", h, kind = "" }: { w?: number | string; h?: number; kind?: "" | "round" | "pill" | "tile" | "grow" }) {
  return <span className={`mm-sk${kind ? ` ${kind}` : ""}`} style={{ ...(kind === "grow" ? {} : { width: w }), ...(h ? { height: h } : {}) }} />;
}
