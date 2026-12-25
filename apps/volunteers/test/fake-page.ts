import { vi } from "vitest";

// A small stand-in for the browser's page, enough for the portal's own client (src/client) to run in Node: elements with
// text, attributes, classes and events, the few selectors the client uses, dialogs, storage, and an address whose hash
// changes the page. The repo carries no DOM library, and the client needs little of one. Nothing is laid out or painted.

export type Ev = { type: string; target: unknown; preventDefault(): void; [k: string]: unknown };
type Handler = (e: Ev) => void;

class Target {
  private readonly handlers = new Map<string, Set<Handler>>();
  addEventListener(type: string, fn: Handler): void { this.handlers.set(type, (this.handlers.get(type) ?? new Set<Handler>()).add(fn)); }
  removeEventListener(type: string, fn: Handler): void { this.handlers.get(type)?.delete(fn); }
  /** Runs what listens here for this event (no bubbling: the client listens on the element itself). */
  fire(type: string, init: Record<string, unknown> = {}): void {
    const e: Ev = { type, target: this, preventDefault: () => undefined, ...init };
    for (const fn of [...(this.handlers.get(type) ?? [])]) fn(e);
  }
}

class Txt {
  parent: El | null = null;
  constructor(public textContent: string) {}
}
type Kid = El | Txt;

let doc: Doc;

export class El extends Target {
  parent: El | null = null;
  kids: Kid[] = [];
  value = "";
  innerHTML = "";
  readonly dataset: Record<string, string> = {};
  private readonly attrs = new Map<string, string>();
  constructor(readonly tag: string) { super(); }

  get tagName(): string { return this.tag.toUpperCase(); }
  getAttribute(k: string): string | null { return this.attrs.get(k) ?? null; }
  hasAttribute(k: string): boolean { return this.attrs.has(k); }
  setAttribute(k: string, v: string): void { this.attrs.set(k, String(v)); }
  removeAttribute(k: string): void { this.attrs.delete(k); }
  private flag(k: string, on: boolean): void { if (on) this.setAttribute(k, ""); else this.removeAttribute(k); }
  get id(): string { return this.getAttribute("id") ?? ""; }
  set id(v: string) { this.setAttribute("id", v); }
  get className(): string { return this.getAttribute("class") ?? ""; }
  set className(v: string) { this.setAttribute("class", v); }
  get disabled(): boolean { return this.hasAttribute("disabled"); }
  set disabled(on: boolean) { this.flag("disabled", on); }
  get checked(): boolean { return this.hasAttribute("checked"); }
  set checked(on: boolean) { this.flag("checked", on); }
  get open(): boolean { return this.hasAttribute("open"); }
  get classList() {
    const all = () => this.className.split(/\s+/).filter(Boolean);
    const put = (c: string, on: boolean) => { this.className = [...all().filter((x) => x !== c), ...(on ? [c] : [])].join(" "); return on; };
    return { contains: (c: string) => all().includes(c), add: (c: string) => put(c, true), remove: (c: string) => put(c, false),
      toggle: (c: string, on = !all().includes(c)) => put(c, on) };
  }

  get textContent(): string { return this.kids.map((k) => k.textContent).join(""); }
  set textContent(v: string) { this.replaceChildren(v); }
  get firstChild(): Kid | null { return this.kids[0] ?? null; }
  get isConnected(): boolean { return this.parent ? this.parent.isConnected : this === doc.documentElement; }
  private put(at: number, nodes: (Kid | string)[]): void {
    for (const n of nodes) {
      const kid = typeof n === "string" ? new Txt(n) : n;
      kid.parent?.removeChild(kid);
      kid.parent = this;
      this.kids.splice(at++, 0, kid);
    }
  }
  append(...nodes: (Kid | string)[]): void { this.put(this.kids.length, nodes); }
  prepend(...nodes: (Kid | string)[]): void { this.put(0, nodes); }
  appendChild(n: Kid): Kid { this.append(n); return n; }
  before(...nodes: (Kid | string)[]): void { this.parent?.put(this.parent.kids.indexOf(this), nodes); }
  replaceChildren(...nodes: (Kid | string)[]): void { for (const k of [...this.kids]) this.removeChild(k); this.append(...nodes); }
  replaceWith(...nodes: (Kid | string)[]): void { this.before(...nodes); this.remove(); }
  removeChild(n: Kid): Kid { this.kids = this.kids.filter((k) => k !== n); n.parent = null; return n; }
  remove(): void { this.parent?.removeChild(this); }

  /** A tag, #id, .class, [attr], [attr="value"] and :not(.class) together, and a space for "somewhere inside". */
  matches(sel: string): boolean {
    const steps = sel.trim().split(/\s+/), last = steps.pop() ?? "";
    for (const [, tag, id, cls, attr, val, not] of last.matchAll(/^([a-z0-9]+)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]|:not\(\.([\w-]+)\)/gi)) {
      if (tag && this.tag !== tag) return false;
      if (id && this.id !== id) return false;
      if (cls && !this.classList.contains(cls)) return false;
      if (attr && (val === undefined ? !this.hasAttribute(attr) : this.getAttribute(attr) !== val)) return false;
      if (not && this.classList.contains(not)) return false;
    }
    if (!steps.length) return true;
    const outer = steps.join(" ");
    for (let up = this.parent; up; up = up.parent) if (up.matches(outer)) return true;
    return false;
  }
  querySelectorAll(sel: string): El[] {
    return this.kids.flatMap((k) => (k instanceof El ? [...(k.matches(sel) ? [k] : []), ...k.querySelectorAll(sel)] : []));
  }
  querySelector(sel: string): El | null { return this.querySelectorAll(sel)[0] ?? null; }

  focus(): void { doc.activeElement = this; }
  select(): void { /* nothing is selected here */ }
  click(): void { if (!this.disabled) this.fire("click"); }
  showModal(): void { this.setAttribute("open", ""); }
  close(): void { if (this.open) { this.removeAttribute("open"); queueMicrotask(() => this.fire("close")); } }
}
class Input extends El {}

class Doc extends Target {
  readonly documentElement = new El("html");
  readonly body = new El("body");
  title = "";
  visibilityState = "visible";
  private focused: El | null = null;
  /** What has the focus; the page itself once that has left the page. */
  get activeElement(): El { return this.focused?.isConnected ? this.focused : this.body; }
  set activeElement(el: El) { this.focused = el; }
  createElement(tag: string): El { return tag === "input" ? new Input(tag) : new El(tag); }
  createElementNS(_ns: string, tag: string): El { return new El(tag); }
  createTextNode(s: string): Txt { return new Txt(s); }
  getElementById(id: string): El | null { return this.documentElement.querySelector(`#${id}`); }
  querySelector(sel: string): El | null { return this.documentElement.querySelector(sel); }
  querySelectorAll(sel: string): El[] { return this.documentElement.querySelectorAll(sel); }
}

const storage = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, String(v)); }, removeItem: (k: string) => { kept.delete(k); } };
};
/** What a browser tab keeps from one page to the next (sessionStorage). */
export type Tab = ReturnType<typeof storage>;

/** What the portal's Worker answers: a status and a body, or no answer at all. */
export type Answer = { status?: number; body?: unknown } | "offline";
export type Server = (name: string, args: Record<string, unknown>) => Answer | Promise<Answer>;

/** Opens an empty portal page at this address, in a tab of its own or in the one a page before it left (`tab`). Every
 *  call to /api goes to `server` by its name ("volunteer_me", "/api/logout"), and is noted in `calls`. */
export function openPage(server: Server, at: { search?: string; hash?: string; tab?: Tab } = {}) {
  doc = new Doc();
  doc.documentElement.append(doc.body);
  const root = new El("div");
  root.id = "app";
  doc.body.append(root);

  type Timer = ReturnType<typeof setTimeout>;
  const timers = new Set<Timer>(), soon = new Set<Timer>(); // every timer, and those due at once
  let asking = 0; // calls on their way
  const win = Object.assign(new Target(), {
    scrollY: 0,
    scrollTo: () => undefined,
    setTimeout: (fn: () => void, ms = 0): Timer => {
      const id: Timer = setTimeout(() => { soon.delete(id); fn(); }, ms);
      timers.add(id);
      if (!ms) soon.add(id);
      return id;
    },
    clearTimeout: (id: Timer) => { soon.delete(id); clearTimeout(id); },
    open: () => ({ closed: false, close: () => undefined }),
  });
  let hash = at.hash ?? "";
  const place = {
    pathname: "/",
    search: at.search ?? "",
    get hash() { return hash; },
    set hash(v: string) {
      const next = v === "#" || v === "" ? "" : v.startsWith("#") ? v : `#${v}`;
      if (next === hash) return;
      hash = next;
      win.setTimeout(() => win.fire("hashchange"));
    },
  };
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", win);
  vi.stubGlobal("location", place);
  vi.stubGlobal("history", { replaceState: (_s: unknown, _t: string, url: string) => { const [path, h] = url.split("#"); hash = h ? `#${h}` : ""; place.search = path.includes("?") ? path.slice(path.indexOf("?")) : ""; } });
  vi.stubGlobal("navigator", { language: "en", userAgent: "test", platform: "", maxTouchPoints: 0 });
  vi.stubGlobal("localStorage", storage());
  const tab = at.tab ?? storage();
  vi.stubGlobal("sessionStorage", tab);
  vi.stubGlobal("HTMLInputElement", Input);
  vi.stubGlobal("fetch", vi.fn(async (path: string, init?: RequestInit) => {
    if (!path.startsWith("/api/")) return new Response("not here", { status: 404 });
    const name = path.replace("/api/rpc/", ""), args = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    calls.push({ name, args });
    asking++;
    const a = await server(name, args);
    asking--;
    if (a === "offline") throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify(a.body ?? null), { status: a.status ?? 200 });
  }));

  const all = (sel: string) => doc.querySelectorAll(sel);
  return {
    document: doc, window: win, location: place, calls, all, tab,
    one: (sel: string) => doc.querySelector(sel),
    /** What the page says (not what a dialog over it says). */
    text: () => root.textContent,
    /** The dialog open over the page, the newest. */
    asked: () => all("dialog[open]").at(-1) ?? null,
    asks: (name: string) => calls.filter((c) => c.name === name),
    /** The button with these words (or this name, for one that is only its mark), anywhere or inside one element. */
    button: (words: string, inside: El = doc.documentElement): El => {
      const hit = inside.querySelectorAll("button").find((b) => b.textContent.trim() === words || b.getAttribute("aria-label") === words);
      if (!hit) throw new Error(`no button "${words}" in: ${inside.textContent}`);
      return hit;
    },
    /** Lets every answer on its way arrive, and what it draws be drawn (a call the test holds back is not waited for). */
    settle: async () => {
      for (let quiet = 0, turn = 0; quiet < 6 && turn < 100; turn++) {
        // a timer due at once still takes a millisecond, in which a fast machine makes all hundred turns
        await new Promise<void>((r) => { if (soon.size) setTimeout(r, 1); else setImmediate(r); });
        quiet = soon.size || asking ? 0 : quiet + 1;
      }
    },
    /** Another page of the portal, as a tap on its tab goes there. */
    async go(to: string) { place.hash = to; await this.settle(); },
    /** The page is closed: none of its timers runs on. */
    close: () => { timers.forEach((id) => clearTimeout(id)); },
  };
}
export type Page = ReturnType<typeof openPage>;
