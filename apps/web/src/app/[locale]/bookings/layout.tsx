import PageFrame from "@/components/site/PageFrame";

// Bookings' frame: the header and the footer, on the screen before late bookings are read (page.tsx's shape between them meanwhile: lib/soon.ts).
export default async function BookingsLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  return <PageFrame locale={(await params).locale} page="account" plain>{children}</PageFrame>;
}
