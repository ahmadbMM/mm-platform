// A registration form's markup as the server draws it (src/forms/site/<name>.markup.ts, written by the form's build). The form's
// script puts every word in the page's language once that language's file has come; until then - a second or more on a phone -
// a visitor read the form in English whatever the site's language (the full hunt of 2026-12-30). So the words that can be seen
// before the script has run are in the page's language from the start. Read by the pages alone, never by the browser.
export type FormMarkup = { markup: string; slots: readonly (readonly [number, number, number])[]; words: Readonly<Record<string, string>> };

/** The markup in a language; in English, and in one the form does not have, as the build wrote it. */
export function markupIn(form: FormMarkup, lang: string): string {
  if (!Object.hasOwn(form.words, lang)) return form.markup;
  const words = JSON.parse(form.words[lang]) as string[];
  let out = "", at = 0;
  for (const [from, to, word] of form.slots) {
    out += form.markup.slice(at, from) + words[word];
    at = to;
  }
  return out + form.markup.slice(at);
}
