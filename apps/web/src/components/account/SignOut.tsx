"use client";

import { signOut } from "./quiet";

// Signing out here signs the booking app out too, on this browser (./keep-turn.ts keepOut).
export default function SignOut({ label }: { label: string }) {
  return (
    <button type="button" className="ac-out" onClick={signOut}>{label}</button>
  );
}
