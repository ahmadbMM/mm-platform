"use client";

import { useEffect } from "react";
import { dropCard } from "@/lib/offline";

/** My Account was read and the account has no member card (no Community member, or no longer one): the copy kept on this
 *  phone goes too. Drawn only after an answer, never when the card could not be read. */
export default function MemberCardGone() {
  useEffect(dropCard, []);
  return null;
}
