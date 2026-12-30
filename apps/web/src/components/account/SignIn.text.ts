// SignIn's own words, in English and Arabic; every other language translates the English
// (src/i18n/tx), a sentence with values in it as its template.
import { OURS } from "@/lib/net-words";

export const T = {
  en: { id: "Email or mobile number", pwd: "Password", go: "Sign in", show: "Show", hide: "Hide",
    errors: { wrong: "That email or mobile and password don't match.", locked: "Too many tries - wait 15 minutes and try again.", missing: "Enter your email or mobile number and your password.", missingId: "Enter your email or mobile number.", missingPwd: "Enter your password.", generic: OURS.en, slow: "Too many tries from this connection - wait a minute and try again.", check: "Please complete the check below, then try again." } as Record<string, string> },
  ar: { id: "البريد الإلكتروني أو رقم الجوال", pwd: "كلمة المرور", go: "تسجيل الدخول", show: "إظهار", hide: "إخفاء",
    errors: { wrong: "البريد أو الجوال وكلمة المرور غير متطابقين.", locked: "محاولات كثيرة. يُرجى الانتظار 15 دقيقة ثم المحاولة مرة أخرى.", missing: "يُرجى إدخال البريد الإلكتروني أو رقم الجوال وكلمة المرور.", missingId: "يُرجى إدخال البريد الإلكتروني أو رقم الجوال.", missingPwd: "يُرجى إدخال كلمة المرور.", generic: OURS.ar, slow: "محاولات كثيرة من هذا الاتصال. يُرجى الانتظار دقيقة ثم المحاولة مرة أخرى.", check: "يُرجى إكمال التحقق أدناه ثم المحاولة مجدداً." } as Record<string, string> },
};
