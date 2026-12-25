// WalletButton's own words, in English and Arabic - the booking app's wallet buttons (its addToWallet, addToGWallet
// and walletErr LANG keys) and the site's own "Too many tries"; every other language translates the English (src/i18n/tx).
export const T = {
  en: { apple: "Add to Apple Wallet", add: "Add to Google Wallet", notYet: "Your place is not confirmed yet - the pass is ready once it is.", err: "Could not create the Wallet pass.", busy: "Too many tries. Please wait a few minutes and try again." },
  ar: { apple: "إضافة إلى Apple Wallet", add: "إضافة إلى Google Wallet", notYet: "لم يُؤكَّد مكانك بعد. تصبح البطاقة جاهزة بعد التأكيد.", err: "تعذّر إنشاء بطاقة Wallet.", busy: "محاولات كثيرة. يُرجى الانتظار بضع دقائق ثم المحاولة مرة أخرى." },
};
