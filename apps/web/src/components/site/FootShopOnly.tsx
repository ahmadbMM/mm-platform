"use client";

import type { ReactNode } from "react";
import { usePathname } from "@/i18n/navigation";
import { inMarketplace } from "@/lib/shell-r2";

// staging (G01, 2026-12-01): the footer's store parts - the payment marks, "Secure SSL checkout" and the returns line -
// are the store's promises, so a Marketplace page (any language) leaves them out: MicroMobility takes no money for a
// Marketplace sale and promises no return on someone else's item. The CR, VAT and SBC lines stay on every page.
export default function FootShopOnly({ children }: { children: ReactNode }) {
  return inMarketplace(usePathname()) ? null : <>{children}</>;
}
