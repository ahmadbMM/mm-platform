import { describe, expect, it } from "vitest";
import { CLOUD_COLORS, cloudKey, colorOf, layoutCloud, type CloudLayout, type Placed } from "../word-cloud";

// The Ask pages' word cloud (components/ask/AskCloud.tsx). A ruler that gives every character
// 55px at a font size of 100px stands in for the browser's.
const ruler = (s: string) => [...s].length * 55;
const overlaps = (a: Placed, b: Placed) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
const words = (n: number) => Array.from({ length: n }, (_, i) => ({ w: `Idea number ${i + 1}`, n: (i % 7) + 1 }));

/** Every word inside the box, none over another: what is wrong with a layout, as a list (empty when it is sound). */
function faults({ height, items }: CloudLayout, width: number): string[] {
  const out: string[] = [];
  for (const p of items) {
    if (!(p.x >= 0 && p.y >= 0 && p.x + p.width <= width + 0.01 && p.y + p.height <= height + 0.01)) out.push(`outside: ${p.w}`);
    if (!(p.size > 0)) out.push(`no size: ${p.w}`);
  }
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (overlaps(items[i], items[j])) out.push(`${items[i].w} over ${items[j].w}`);
  return out;
}
const sound = (laid: CloudLayout, width: number, label: string) => expect(faults(laid, width), label).toEqual([]);

describe("the word cloud", () => {
  it("places every answer, inside the box, none over another", () => {
    for (const width of [320, 390, 760, 1060]) {
      for (const n of [1, 5, 40, 200]) {
        const laid = layoutCloud(words(n), width, ruler);
        expect(laid.items.length, `${n} at ${width}`).toBe(n);
        sound(laid, width, `${n} at ${width}`);
      }
    }
  });
  it("lays 200 answers out in well under 50 ms, on a phone and on a wide screen", () => {
    for (const width of [320, 1060]) {
      const list = words(200);
      layoutCloud(list, width, ruler); // the first run readies the code
      let best = Infinity;
      for (let i = 0; i < 5; i++) {
        const from = performance.now();
        layoutCloud(list, width, ruler);
        best = Math.min(best, performance.now() - from);
      }
      expect(best, `at ${width}`).toBeLessThan(50);
    }
  });
  it("draws no word under the least size asked for (12px in Arabic and Urdu), however many there are", () => {
    for (const width of [320, 760]) {
      const laid = layoutCloud(words(200), width, ruler, { least: 12 });
      expect(Math.min(...laid.items.map((p) => p.size)), `at ${width}`).toBeGreaterThanOrEqual(12);
      sound(laid, width, `at ${width}`);
    }
    expect(Math.min(...layoutCloud(words(200), 320, ruler).items.map((p) => p.size))).toBeLessThan(12); // the others keep theirs
  });
  it("draws an answer sent more often larger, the most sent in the middle", () => {
    const { height, items } = layoutCloud([{ w: "Face painting", n: 9 }, { w: "Pony rides", n: 3 }, { w: "Kites", n: 1 }], 900, ruler);
    const [a, b, c] = items;
    expect(a.size).toBeGreaterThan(b.size);
    expect(b.size).toBeGreaterThan(c.size);
    expect(Math.abs(a.x + a.width / 2 - 450)).toBeLessThan(2);
    expect(Math.abs(a.y + a.height / 2 - height / 2)).toBeLessThan(2);
  });
  it("puts the most sent first whatever order they come in, and lays the same words out the same way", () => {
    const mixed = [{ w: "Kites", n: 1 }, { w: "Face painting", n: 9 }, { w: "Pony rides", n: 3 }];
    const { items } = layoutCloud(mixed, 900, ruler);
    expect(items.map((p) => p.w)).toEqual(["Face painting", "Pony rides", "Kites"]);
    expect(layoutCloud(mixed, 900, ruler)).toEqual(layoutCloud(mixed, 900, ruler));
    expect(layoutCloud(words(80), 700, ruler)).toEqual(layoutCloud(words(80), 700, ruler));
  });
  it("stands some words on their side when the look asks, never the most sent, and still none over another", () => {
    const list = Array.from({ length: 30 }, (_, i) => ({ w: `Word${i + 1}`, n: 30 - i }));
    for (const width of [360, 760, 1060]) {
      const flat = layoutCloud(list, width, ruler);
      expect(flat.items.some((p) => p.turned), `flat at ${width}`).toBe(false);
      const mixed = layoutCloud(list, width, ruler, { mixed: true });
      expect(mixed.items.length).toBe(30);
      sound(mixed, width, `mixed at ${width}`);
      expect(mixed.items[0].turned, `the most sent at ${width}`).toBe(false);
      // a word on its side is as tall as it is long: its box is the other way up
      for (const p of mixed.items.filter((x) => x.turned)) expect(p.height, p.w).toBeGreaterThan(p.width);
      for (const p of mixed.items.filter((x) => !x.turned)) expect(p.width, p.w).toBeGreaterThan(p.height);
      expect(layoutCloud(list, width, ruler, { mixed: true })).toEqual(mixed);
    }
    // on a wide box some of thirty do turn
    expect(layoutCloud(list, 1060, ruler, { mixed: true }).items.filter((p) => p.turned).length).toBeGreaterThan(0);
    // in a box of a set height too (the big screen)
    const screen = layoutCloud(list, 1600, ruler, { height: 600, mixed: true });
    sound(screen, 1600, "mixed on the screen");
    expect(screen.height).toBeLessThanOrEqual(600);
  });
  it("keeps a long answer inside a phone's width", () => {
    const { items } = layoutCloud([{ w: "x".repeat(40), n: 5 }, { w: "Swings", n: 1 }], 320, ruler);
    expect(items[0].width).toBeLessThanOrEqual(320);
  });
  it("draws a short answer on one line, its whole text, as high as one line", () => {
    for (const width of [320, 1060]) {
      for (const p of layoutCloud([...words(40), { w: "x".repeat(29), n: 2 }], width, ruler).items) {
        expect(p.lines, p.w).toEqual([p.w]);
        expect(p.height, p.w).toBeCloseTo(p.lead + 2, 6);
        expect(p.lead, p.w).toBeCloseTo(p.size * 1.15, 0);
      }
    }
  });
  it("breaks a long answer at its spaces onto lines no wider than about 28 characters, inside the box and over no other", () => {
    const text = Array.from({ length: 30 }, (_, i) => `idea${i + 1} for the corniche ride`).join(" ").slice(0, 2000).trim();
    const list = [{ w: "Kites", n: 4 }, { w: text, n: 1 }, { w: "Face painting", n: 3 }, ...words(12)];
    for (const [width, height] of [[320, 0], [390, 0], [760, 0], [1060, 0], [1600, 620], [640, 300]]) {
      const label = `${width}x${height}`;
      const laid = layoutCloud(list, width, ruler, height ? { height } : {});
      expect(laid.items.length, label).toBe(list.length);
      sound(laid, width, label);
      const long = laid.items.find((p) => p.w === text)!;
      expect(long.lines.length, label).toBeGreaterThan(5);
      expect(long.lines.join(" "), label).toBe(text);
      for (const l of long.lines) expect(ruler(l), `${label}: ${l}`).toBeLessThanOrEqual(1600);
      expect(long.width, label).toBeLessThanOrEqual(width);
      expect(long.height, label).toBeCloseTo(long.lines.length * long.lead + 2, 6);
      // every other answer stays on one line
      for (const p of laid.items.filter((x) => x !== long)) expect(p.lines, `${label}: ${p.w}`).toEqual([p.w]);
    }
  });
  it("gives a word longer than a line a line of its own, and never stands a long answer on its side", () => {
    const text = `see ${"x".repeat(45)} and more ideas for the next ride along the sea`;
    const { items } = layoutCloud([{ w: "Kites", n: 2 }, { w: text, n: 1 }], 390, ruler);
    const long = items.find((p) => p.w === text)!;
    expect(long.lines).toEqual(["see", "x".repeat(45), "and more ideas for the next", "ride along the sea"]);
    expect(long.width).toBeLessThanOrEqual(390);
    const many = Array.from({ length: 30 }, (_, i) => ({ w: i % 3 ? `Word${i + 1}` : `Answer ${i + 1} is a sentence that runs past one line`, n: 30 - i }));
    for (const width of [360, 1060]) {
      const mixed = layoutCloud(many, width, ruler, { mixed: true });
      sound(mixed, width, `mixed at ${width}`);
      for (const p of mixed.items.filter((x) => x.lines.length > 1)) expect(p.turned, p.w).toBe(false);
    }
  });
  it("holds the longest answers there are (2,000 characters) on a phone and on the big screen, quickly", () => {
    const longest = (i: number) => `${i + 1} ${"a few words ".repeat(170)}`.slice(0, 2000).trim();
    const list = [...Array.from({ length: 30 }, (_, i) => ({ w: longest(i), n: 1 })), ...words(120)];
    for (const [width, height] of [[320, 0], [1060, 0], [1600, 620]]) {
      const laid = layoutCloud(list, width, ruler, height ? { height } : {});
      expect(laid.items.length).toBe(150);
      sound(laid, width, `${width}x${height}`);
      let best = Infinity;
      for (let i = 0; i < 3; i++) {
        const from = performance.now();
        layoutCloud(list, width, ruler, height ? { height } : {});
        best = Math.min(best, performance.now() - from);
      }
      expect(best, `${width}x${height}`).toBeLessThan(50);
    }
  });
  it("on the big screen keeps a long answer within half the box's height, and the other words as large as without it", () => {
    const base = [{ w: "Kites", n: 6 }, { w: "Face painting", n: 4 }, { w: "BBQ", n: 3 }, { w: "Pony rides", n: 2 }, { w: "Yoga", n: 1 }];
    const longest = `${"a shaded rest stop with cold water ".repeat(60)}`.slice(0, 2000).trim();
    for (const [width, height] of [[1600, 620], [1100, 420]]) {
      const without = layoutCloud(base, width, ruler, { height });
      const laid = layoutCloud([...base, { w: longest, n: 1 }], width, ruler, { height });
      sound(laid, width, `${width}x${height}`);
      const long = laid.items.find((p) => p.w === longest)!;
      expect(long.height, `${width}x${height}`).toBeLessThanOrEqual(height / 2 + 0.01);
      for (const p of without.items) expect(laid.items.find((x) => x.w === p.w)!.size, `${width}x${height}: ${p.w}`).toBe(p.size);
    }
  });
  it("fills a box of a given height (the big screen) without growing it, however many answers", () => {
    for (const [width, height] of [[1600, 620], [1100, 420], [640, 300]]) {
      for (const n of [1, 12, 60, 150]) {
        const laid = layoutCloud(words(n), width, ruler, { height });
        expect(laid.height, `${n} in ${width}x${height}`).toBe(height);
        expect(laid.items.length, `${n} in ${width}x${height}`).toBe(n);
        sound(laid, width, `${n} in ${width}x${height}`);
      }
    }
    // a big screen draws a small cloud large
    const few = layoutCloud(words(5), 1600, ruler, { height: 620 });
    expect(Math.max(...few.items.map((p) => p.size))).toBeGreaterThan(60);
  });
  it("packs the words in rows when no spiral holds them: a box far too small still shows every answer", () => {
    const tight = layoutCloud(words(150), 240, ruler, { height: 120 });
    expect(tight.items.length).toBe(150);
    expect(tight.height).toBe(120);
    sound(tight, 240, "150 in 240x120");
    const long = Array.from({ length: 60 }, (_, i) => ({ w: `A much longer answer than the others, number ${i + 1}`, n: 60 - i }));
    const narrow = layoutCloud(long, 200, ruler);
    expect(narrow.items.length).toBe(60);
    sound(narrow, 200, "60 long at 200");
  });
  it("draws nothing for no answers, or a box too narrow to draw in", () => {
    expect(layoutCloud([], 800, ruler)).toEqual({ height: 0, items: [] });
    expect(layoutCloud([{ w: "  ", n: 3 }, { w: "Kites", n: 0 }], 800, ruler)).toEqual({ height: 0, items: [] });
    expect(layoutCloud(words(3), 40, ruler)).toEqual({ height: 0, items: [] });
    expect(layoutCloud(words(3), Number.NaN, ruler)).toEqual({ height: 0, items: [] });
  });
  it("gives a word the same colour whatever else is in the cloud, and groups as the database does", () => {
    expect(cloudKey(" Face  painting! ")).toBe(cloudKey("face painting"));
    expect(cloudKey("رسم على الوجه")).toBe("رسمعلىالوجه");
    expect(colorOf(cloudKey("Face painting"))).toBe(colorOf(cloudKey("FACE PAINTING")));
    const seen = new Set(words(60).map((x) => colorOf(cloudKey(x.w))));
    expect(seen.size).toBe(CLOUD_COLORS);
  });
});
