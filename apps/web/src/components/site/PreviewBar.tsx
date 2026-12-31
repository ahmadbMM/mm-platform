"use client";

import { useL } from "@/i18n/TxProvider";
import { localeInfo } from "@/i18n/locales";

// Shown only to staff previewing a page visitors do not get yet: the whole site while it is
// Coming Soon, a page staff have not switched on, or (`words`) a page with the words they have not published.
export default function PreviewBar({ locale, words = false }: { locale: string; words?: boolean }) {
  const tx = useL();
  return (
    <div className="mm-preview-bar" role="status" dir={localeInfo(locale).dir}>
      <span><strong>{tx("Staff preview", "معاينة الموظفين")}</strong> · {words ? tx("these words are not published yet", "هذه النصوص غير منشورة بعد") : tx("visitors don't see this page yet", "الزوار لا يرون هذه الصفحة بعد")}</span>
      <button type="button" onClick={() => fetch("/api/preview", { method: "DELETE" }).finally(() => window.location.replace("/"))}>
        {tx("Exit preview", "إنهاء المعاينة")}
      </button>
    </div>
  );
}
