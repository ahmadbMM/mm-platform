import { vi } from "vitest";

// Enough of a browser's document for React's own client renderer to run the site's client components in a test, their
// effects, portals and presses included (there is no jsdom here): elements, text, attributes, class names, simple
// selectors (a tag, .class, [attribute], and lists of them), focus, bubbling events, MutationObserver (what is added and
// taken out, anywhere in the page) and the two storages. As in a browser, nothing in an inert part takes a press or the focus.
const HTML = "http://www.w3.org/1999/xhtml";

type Heard = (e: MiniEvent) => void;
type MiniEvent = { type: string; target: MiniNode; bubbles: boolean; cancelable: boolean; timeStamp: number; defaultPrevented: boolean; preventDefault(): void; stopPropagation(): void };

const watching = new Set<MiniObserver>();
class MiniObserver {
  private due = false;
  constructor(private readonly fn: () => void) {}
  observe() { watching.add(this); }
  disconnect() { watching.delete(this); }
  told() {
    if (this.due) return;
    this.due = true;
    queueMicrotask(() => { this.due = false; if (watching.has(this)) this.fn(); });
  }
}

class MiniNode {
  parentNode: MiniNode | null = null;
  childNodes: MiniNode[] = [];
  nodeValue: string | null = null;
  private heard: { type: string; fn: Heard; capture: boolean }[] = [];
  constructor(readonly nodeType: number, readonly nodeName: string, readonly ownerDocument: MiniDocument | null) {}
  get firstChild(): MiniNode | null { return this.childNodes[0] ?? null; }
  get lastChild(): MiniNode | null { return this.childNodes[this.childNodes.length - 1] ?? null; }
  get nextSibling(): MiniNode | null { return this.beside(1); }
  get previousSibling(): MiniNode | null { return this.beside(-1); }
  get parentElement(): MiniElement | null { return this.parentNode instanceof MiniElement ? this.parentNode : null; }
  get children(): MiniElement[] { return this.childNodes.filter((n): n is MiniElement => n instanceof MiniElement); }
  get isConnected(): boolean { return this.nodeType === 9 || !!this.parentNode?.isConnected; }
  get textContent(): string { return this.nodeValue ?? this.childNodes.map((n) => n.textContent).join(""); }
  set textContent(v: string) {
    if (this.nodeType !== 1) { this.nodeValue = v; return; }
    for (const n of [...this.childNodes]) this.removeChild(n);
    if (v && this.ownerDocument) this.appendChild(this.ownerDocument.createTextNode(v));
  }
  private beside(by: number): MiniNode | null {
    const all = this.parentNode?.childNodes ?? [];
    return all[all.indexOf(this) + by] ?? null;
  }
  contains(n: MiniNode | null): boolean { return n === this || (!!n && this.contains(n.parentNode)); }
  appendChild<N extends MiniNode>(n: N): N { return this.insertBefore(n, null); }
  insertBefore<N extends MiniNode>(n: N, before: MiniNode | null): N {
    n.parentNode?.removeChild(n);
    this.childNodes.splice(before ? this.childNodes.indexOf(before) : this.childNodes.length, 0, n);
    n.parentNode = this;
    if (this.isConnected) watching.forEach((o) => o.told());
    return n;
  }
  removeChild<N extends MiniNode>(n: N): N {
    this.childNodes.splice(this.childNodes.indexOf(n), 1);
    n.parentNode = null;
    if (this.isConnected) watching.forEach((o) => o.told());
    return n;
  }
  remove() { this.parentNode?.removeChild(this); }
  addEventListener(type: string, fn: Heard, how?: boolean | { capture?: boolean }) {
    this.heard.push({ type, fn, capture: how === true || (typeof how === "object" && !!how.capture) });
  }
  removeEventListener(type: string, fn: Heard, how?: boolean | { capture?: boolean }) {
    const capture = how === true || (typeof how === "object" && !!how.capture);
    this.heard = this.heard.filter((h) => !(h.type === type && h.fn === fn && h.capture === capture));
  }
  /** `type` on this node, down from the document and back up, with what else the event carries (`key`). */
  fire(type: string, more: Record<string, unknown> = {}) {
    let stopped = false;
    const e: MiniEvent = {
      type, target: this, bubbles: true, cancelable: true, timeStamp: Date.now(), defaultPrevented: false,
      preventDefault() { e.defaultPrevented = true; }, stopPropagation() { stopped = true; }, ...more,
    };
    const up: MiniNode[] = [this];
    for (let n = this.parentNode; n; n = n.parentNode) up.push(n);
    for (const [nodes, capture] of [[[...up].reverse(), true], [up, false]] as const) {
      for (const n of nodes) {
        for (const h of [...n.heard]) if (!stopped && h.type === type && h.capture === capture) h.fn(e);
      }
    }
  }
}

class MiniElement extends MiniNode {
  readonly tagName: string;
  readonly style: Record<string, unknown> = {};
  private readonly attrs = new Map<string, string>();
  constructor(tag: string, doc: MiniDocument, readonly namespaceURI: string = HTML) {
    super(1, namespaceURI === HTML ? tag.toUpperCase() : tag, doc);
    this.tagName = this.nodeName;
    Object.defineProperty(this.style, "setProperty", { value: (k: string, v: string) => { this.style[k] = v; } });
  }
  getAttribute(k: string) { return this.attrs.get(k) ?? null; }
  hasAttribute(k: string) { return this.attrs.has(k); }
  setAttribute(k: string, v: unknown) { this.attrs.set(k, String(v)); }
  setAttributeNS(_ns: string, k: string, v: unknown) { this.setAttribute(k, v); }
  removeAttribute(k: string) { this.attrs.delete(k); }
  get className() { return this.getAttribute("class") ?? ""; }
  set className(v: string) { this.setAttribute("class", v); }
  get classList() {
    const now = () => this.className.split(/\s+/).filter(Boolean);
    return {
      contains: (c: string) => now().includes(c),
      add: (c: string) => { if (!now().includes(c)) this.setAttribute("class", [...now(), c].join(" ")); },
      remove: (c: string) => this.setAttribute("class", now().filter((x) => x !== c).join(" ")),
    };
  }
  matches(selector: string): boolean {
    return selector.split(",").some((one) => (one.match(/\.[\w-]+|\[[\w-]+\]|[\w-]+/g) ?? []).every((t) =>
      t[0] === "." ? this.classList.contains(t.slice(1)) : t[0] === "[" ? this.hasAttribute(t.slice(1, -1)) : this.tagName.toLowerCase() === t.toLowerCase()));
  }
  closest(selector: string): MiniElement | null { return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null; }
  querySelectorAll(selector: string): MiniElement[] {
    return this.children.flatMap((c) => [...(c.matches(selector) ? [c] : []), ...c.querySelectorAll(selector)]);
  }
  querySelector(selector: string): MiniElement | null { return this.querySelectorAll(selector)[0] ?? null; }
  focus() { if (this.ownerDocument && !this.closest("[inert]")) this.ownerDocument.activeElement = this; }
  click() { if (!this.closest("[inert]")) this.fire("click"); }
  requestSubmit() { if (!this.closest("[inert]")) this.fire("submit"); }
}

class MiniDocument extends MiniNode {
  readonly defaultView = globalThis;
  readonly documentElement: MiniElement;
  readonly body: MiniElement;
  private active: MiniElement | null = null;
  constructor() {
    super(9, "#document", null);
    this.documentElement = this.appendChild(this.createElement("html"));
    this.body = this.documentElement.appendChild(this.createElement("body"));
  }
  get activeElement(): MiniElement { return this.active?.isConnected ? this.active : this.body; }
  set activeElement(el: MiniElement) { this.active = el; }
  createElement(tag: string) { return new MiniElement(tag, this); }
  createElementNS(ns: string, tag: string) { return new MiniElement(tag, this, ns); }
  createTextNode(text: string) { const n = new MiniNode(3, "#text", this); n.nodeValue = text; return n; }
  querySelectorAll(selector: string) { return this.documentElement.querySelectorAll(selector); }
  querySelector(selector: string) { return this.documentElement.querySelector(selector); }
}

const storage = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, String(v)); }, removeItem: (k: string) => { kept.delete(k); } };
};

/** An empty page in place of the last one: the globals the site's components and React look for. Put it up before
 *  react-dom/client is imported (it looks for a document as it loads); vi.unstubAllGlobals() takes it down. */
export function miniPage() {
  watching.clear();
  const g = {
    window: globalThis, document: new MiniDocument(), HTMLElement: MiniElement, HTMLIFrameElement: class {}, MutationObserver: MiniObserver,
    localStorage: storage(), sessionStorage: storage(), location: { search: "", reload: () => {} }, IS_REACT_ACT_ENVIRONMENT: true,
    // what a file listens for on the window itself (the browser's install prompt, a page shown again) never happens here
    addEventListener: () => {}, removeEventListener: () => {},
  };
  for (const [k, v] of Object.entries(g)) vi.stubGlobal(k, v);
}
