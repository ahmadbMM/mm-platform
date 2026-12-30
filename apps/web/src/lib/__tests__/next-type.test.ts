import { describe, expect, it } from "vitest";
import type { BookAccount } from "../booking";
import type { RideSession } from "../rides";
import { nextForTypes, typeNightOf, typesShort, type TypeNight } from "../xp/next-type";

// The night offered under a bike type that says Waitlist (the owner's pick 34, 2026-12-30).
const acct = { hidden: [], live: {}, rejected: [], gender: "female" } as Pick<BookAccount, "hidden" | "live" | "rejected" | "gender">;
const night = (id: string, p: Partial<TypeNight> = {}): TypeNight => ({ id, href: `/${id}`, label: `Book ${id}`, kind: "jcc", community: false, gender: null, closedTypes: [], left: 20, typeLeft: { Road: 5, Hybrid: 5 }, ...p });
const r = (...types: string[]) => types.map((type) => ({ type: type as "Road" }));

describe("the next night that still has the types picked", () => {
  it("is the first one with a bike of each type and a place for each rider", () => {
    const l = [night("a", { typeLeft: { Road: 0, Hybrid: 9 } }), night("b", { typeLeft: { Road: 1, Hybrid: 9 } }), night("c")];
    expect(nextForTypes(l, r("Road"), acct)?.id).toBe("b");
    expect(nextForTypes(l, r("Road", "Road"), acct)?.id).toBe("c"); // both of them ride
    expect(nextForTypes([night("a", { left: 1 }), night("b")], r("Road", ""), acct)?.id).toBe("b"); // a rider still choosing needs a place too
    expect(nextForTypes(l.slice(0, 1), r("Road"), acct)).toBeNull();
  });
  it("never one held, refused before, for the other gender, or without the type", () => {
    expect(nextForTypes([night("a")], r("Road"), { ...acct, live: { a: 1 } })).toBeNull();
    expect(nextForTypes([night("a")], r("Road"), { ...acct, rejected: ["a"] })).toBeNull();
    expect(nextForTypes([night("a", { gender: "male" })], r("Road"), acct)).toBeNull();
    expect(nextForTypes([night("a", { closedTypes: ["Road"] })], r("Road"), acct)).toBeNull();
    expect(nextForTypes([night("a")], r("Road Carbon"), { ...acct, hidden: ["Road Carbon"] })).toBeNull();
  });
  it("a night whose places by type could not be read is not offered; one that counts none is", () => {
    const s = { id: "a", kind: "jcc", left: 9, typePlaces: { Road: 5 } } as unknown as RideSession;
    expect(typeNightOf(s, { href: "/a", label: "A" }, {})).toBeNull();
    expect(typeNightOf(s, { href: "/a", label: "A" }, { Road: 0 })).toMatchObject({ typeLeft: { Road: 0 } });
    expect(typeNightOf({ ...s, typePlaces: undefined } as RideSession, { href: "/a", label: "A" }, {})).toMatchObject({ id: "a", left: 9 });
  });
  it("the nights are read only where a type can say Waitlist to a party", () => {
    expect(typesShort({ kind: "jcc", full: false }, { Road: 3 }, 3)).toBe(false);
    expect(typesShort({ kind: "jcc", full: false }, { Road: 2 }, 3)).toBe(true);
    expect(typesShort({ kind: "jcc", full: true }, {}, 3)).toBe(true);
    expect(typesShort({ kind: "petromin", full: false }, { Road: 0 }, 3)).toBe(false); // says Full there: nothing to wait for
    expect(typesShort({ kind: "jcc", full: false, closedTypes: ["Kids"] }, { Kids: 0, Road: 9 }, 3)).toBe(false); // not offered at all
  });
});
