import PageFrame from "@/components/site/PageFrame";

// My Account's frame: the header and the footer stand still while one of its pages gives way to another, and are on the
// screen before a late account is read ([[...part]]/page.tsx fills the space between them meanwhile: lib/soon.ts).
export default async function AccountLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  return <PageFrame locale={(await params).locale} page="account" plain>{children}</PageFrame>;
}
