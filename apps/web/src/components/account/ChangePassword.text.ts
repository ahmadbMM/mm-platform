// ChangePassword's own words, in English and Arabic - the booking app's own for its forced change
// (pwdMustTitle, pwdMustSub, pwdMustNew, pwdMustSave, pwdMustSame) and the sign-up's password rule (errPasswordLen,
// errPasswordCommon, errPasswordOld, fixPwHint); every other language translates the English (src/i18n/tx).
export const T = {
  en: {
    title: "Choose your own password",
    sub: "Choose a password that only you know. You sign in with it from now on.",
    pwd: "New password",
    hint: "At least 8 characters.",
    save: "Save password", back: "Back",
    errors: {
      weak: "Use at least 8 characters.",
      common: "This password is too easy to guess. Choose another.",
      old: "Use at least 8 characters, with an upper-case letter and a number.",
      same: "Choose a password different from the temporary one.",
      expired: "Your sign-in has timed out. Please sign in again.",
      busy: "Too many tries. Please wait a few minutes and try again.",
      generic: "It could not be sent. Check the connection and try again.",
    } as Record<string, string>,
  },
  ar: {
    title: "اختيار كلمة مرور خاصة بك",
    sub: "يُرجى اختيار كلمة مرور لا يعرفها غيرك، لاستخدامها في تسجيل الدخول من الآن.",
    pwd: "كلمة المرور الجديدة",
    hint: "8 أحرف على الأقل.",
    save: "حفظ كلمة المرور", back: "رجوع",
    errors: {
      weak: "يُرجى استخدام 8 أحرف على الأقل.",
      common: "كلمة المرور هذه سهلة التخمين. يُرجى اختيار كلمة مرور أخرى.",
      old: "يُرجى استخدام 8 أحرف على الأقل، منها حرف إنجليزي كبير (A-Z) ورقم.",
      same: "يُرجى اختيار كلمة مرور مختلفة عن كلمة المرور المؤقتة.",
      expired: "انتهت مهلة تسجيل الدخول. يُرجى تسجيل الدخول مجدداً.",
      busy: "محاولات كثيرة. يُرجى الانتظار بضع دقائق ثم المحاولة مرة أخرى.",
      generic: "تعذّر الإرسال. يُرجى التحقق من الاتصال والمحاولة مرة أخرى.",
    } as Record<string, string>,
  },
};
