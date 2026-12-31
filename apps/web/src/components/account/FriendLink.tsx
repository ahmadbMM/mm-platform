"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { companyKept, companyParked } from "@/lib/company-link";
import { friendCode } from "@/lib/friends";
import { FRIEND_CODE } from "./quiet";

// A friend's link (micromobility.sa/account/friends?friend=CODE; the booking app's /?friend=CODE, 2026-12-31): the code
// comes off the address and is kept on this device, a week at most, until the rider is signed in, as a company challenge's
// is (CompanyLink.tsx). Signed in, with a code kept, the account opens Friends, which asks before it connects (AccFriends).
export default function FriendLink({ signedIn, onPage }: { signedIn: boolean; onPage: boolean }) {
  const router = useRouter();
  useEffect(() => {
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.has("friend")) {
        const c = friendCode(u.searchParams.get("friend"));
        if (c) localStorage.setItem(FRIEND_CODE, companyKept(c));
        u.searchParams.delete("friend");
        window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
      }
      if (signedIn && !onPage && companyParked(localStorage.getItem(FRIEND_CODE))) router.replace("/account/friends");
    } catch { /* storage off: the code box is there to type it */ }
  }, [signedIn, onPage, router]);
  return null;
}

/** The code kept from a link, taken off the device (asked about once); "" for none. */
export function takeFriendCode(): string {
  try {
    const c = companyParked(localStorage.getItem(FRIEND_CODE));
    localStorage.removeItem(FRIEND_CODE);
    return c;
  } catch { return ""; }
}
