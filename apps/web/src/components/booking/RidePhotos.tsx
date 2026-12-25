import type { Locale } from "@/i18n/locales";

// "Photos" on a past booking (lib/ride-photos.ts): the session's pictures, in a tab of their own. The word is the booking
// app's catPhotos in every language (app.src.html and its i18n/<code>.json).
export const PHOTOS_WORD: Record<Locale, string> = {
  en: "Photos", ar: "الصور", id: "Foto", ms: "Foto", de: "Fotos", es: "Fotos", fr: "Photos", pt: "Fotos", tl: "Mga larawan", ru: "Фото",
  ur: "تصویریں", hi: "फ़ोटो", ne: "फोटोहरू", bn: "ছবি", zh: "照片", ja: "写真",
};

const Camera = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z" /><circle cx="12" cy="13" r="3.4" />
  </svg>
);

export default function RidePhotos({ href, locale, className, icon = false }: { href: string | null | undefined; locale: string; className: string; icon?: boolean }) {
  if (!href) return null;
  return <a className={className} href={href} target="_blank" rel="noopener noreferrer">{icon && <Camera />}{PHOTOS_WORD[locale as Locale] ?? PHOTOS_WORD.en}</a>;
}
