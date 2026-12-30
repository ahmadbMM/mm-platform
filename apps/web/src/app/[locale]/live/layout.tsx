import PageFrame from "@/components/site/PageFrame";

// The live ride map's frame: the header and the footer, on the screen before a late ride is read (page.tsx's shape between them meanwhile: lib/soon.ts).
export default async function LiveLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  return <PageFrame locale={(await params).locale} plain>{children}</PageFrame>;
}
