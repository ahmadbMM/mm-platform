import { beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/client/app";
import { endVisit, hasNews, isNews, markSeen } from "../src/client/news";

const ago = (days: number) => new Date(Date.now() - days * 86400_000).toISOString();
const me = (id: number, answered: string | null) => { app.me = { user: { id }, answered_at: answered } as never; };

describe("answers not seen yet", () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    endVisit();
  });
  it("shows a recent answer until the page is opened, and New for that visit alone", () => {
    me(1, ago(1));
    expect(hasNews()).toBe(true);
    markSeen([app.me!.answered_at, null]);
    expect(hasNews()).toBe(false);
    expect(isNews(app.me!.answered_at)).toBe(true);
    endVisit();
    expect(isNews(app.me!.answered_at)).toBe(false);
  });
  it("says nothing of an old answer on a new device, or when the database sends none", () => {
    me(2, ago(30));
    expect(hasNews()).toBe(false);
    me(2, null);
    expect(hasNews()).toBe(false);
  });
  it("keeps each login's own", () => {
    me(3, ago(1));
    markSeen([app.me!.answered_at]);
    me(4, ago(1));
    endVisit();
    expect(hasNews()).toBe(true);
  });
});
