// Enter as the keyboard's Next on a sign-in or sign-up form (the booking app's _authNext, UX round 2026-12-08): the
// browser's own submit (the button, or Enter in the last box) sends the form, so a password manager offers to save and
// fill; Enter in any earlier box moves to the next one. A box marked data-enter-go (the sign-in's first) sends the form
// when the next box is already filled (a password manager filled both).
export function enterNext(e: React.KeyboardEvent<HTMLFormElement>) {
  const el = e.target;
  if (e.key !== "Enter" || e.nativeEvent.isComposing || !(el instanceof HTMLInputElement) || el.type === "checkbox" || el.type === "radio") return;
  const boxes = [...e.currentTarget.querySelectorAll<HTMLInputElement>('input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"])')]
    .filter((x) => !x.disabled && x.getClientRects().length > 0);
  const next = boxes[boxes.indexOf(el) + 1];
  if (!next || (el.dataset.enterGo !== undefined && next.value)) return;
  e.preventDefault();
  next.focus();
}
