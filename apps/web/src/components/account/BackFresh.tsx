"use client";

import { useEffect } from "react";
import { watchBack } from "./quiet";

/** On every page: one that Back brings back whole is loaded anew when someone signed in or out since (./quiet.ts watchBack). */
export default function BackFresh() {
  useEffect(watchBack, []);
  return null;
}
