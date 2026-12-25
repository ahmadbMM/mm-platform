"use client";

import { useEffect } from "react";
import { keepWatch } from "./keep";
import { watchBack } from "./quiet";

/** On every page: one that Back brings back whole is loaded anew when someone signed in or out since (./quiet.ts watchBack).
 *  And a Log out made in the booking app ends the sign-in here (./keep.ts keepWatch). */
export default function BackFresh() {
  useEffect(watchBack, []);
  useEffect(keepWatch, []);
  return null;
}
