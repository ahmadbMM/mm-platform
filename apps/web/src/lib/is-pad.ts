/** An iPad says it is a Mac; a Mac has no touch screen. Only the page can tell (lib/device.ts). */
export const isPad = (): boolean => typeof navigator !== "undefined" && /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1;
