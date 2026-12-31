/** A WhatsApp link staff set (Website > Social links) with the message already started. A link that is not WhatsApp's own
 *  (a short link staff put in its place) is left as it is: it would not take the text. */
export function waWith(href: string, text: string): string {
  if (!/^https:\/\/(?:wa\.me|api\.whatsapp\.com)\//i.test(href) || !text) return href;
  const base = href.replace(/([?&])text=[^&]*&?/, "$1").replace(/[?&]$/, "");
  return `${base}${base.includes("?") ? "&" : "?"}text=${encodeURIComponent(text)}`;
}
