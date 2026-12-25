import { describe, expect, it } from "vitest";
import type { forVisitor } from "../account";
import { builtCall, type RpcCall } from "../rpc-types";
import { ahead, functionsOf, render } from "../../../../../scripts/rpc-names.mjs";

// scripts/rpc-names.mjs reads the booking app's migrations into lib/rpc-names.ts, which types the site's database calls.
const rows = (...sql: string[]) => render(functionsOf(sql)).split("\n").filter((l: string) => l.startsWith("  "));

describe("the database's functions, read from migrations", () => {
  it("takes the arguments' names, and which may be left out", () => {
    expect(rows(`create or replace function public.a_b(p_id text, p_n numeric(10,2) default 1.5, p_t text = 'x, (y', p_list text[] default '{}'::text[]) returns text language sql as $$ select ';' $$;`))
      .toEqual(["  a_b: { p_id: unknown; p_n?: unknown; p_t?: unknown; p_list?: unknown };"]);
    expect(rows("create function f() returns int as $f$ begin; end $f$;")).toEqual(["  f: Record<string, never>;"]);
  });
  it("keeps the latest definition, however the two are written", () => {
    expect(rows(`CREATE FUNCTION "public"."f"("p_a" "text", "p_b" int) RETURNS void AS $$ $$;`, "create or replace function f(p_a text, p_c integer) returns void as $$ $$;"))
      .toEqual(["  f: { p_a: unknown; p_c: unknown };"]);
  });
  it("forgets a dropped function, and keeps two that share a name", () => {
    const two = "create function f(p_a text) returns void as $$ $$; create function f(p_a text, p_b timestamptz) returns void as $$ $$;";
    expect(rows(two)).toEqual(["  f: { p_a: unknown } | { p_a: unknown; p_b: unknown };"]);
    expect(rows(two, "drop function if exists public.f(text);")).toEqual(["  f: { p_a: unknown; p_b: unknown };"]);
    expect(rows(two, "drop function f(text, timestamp with time zone);")).toEqual(["  f: { p_a: unknown };"]);
  });
  it("reads a function a DO block creates", () => {
    expect(rows("do $do$ begin -- create function no(p text)\n if x then return; end if; execute $f$ create or replace function public.h(p_key text, p_pay uuid) returns jsonb as $$ $$ $f$; end $do$;"))
      .toEqual(["  h: { p_key: unknown; p_pay: unknown };"]);
  });
  it("reads no function out of a comment or a body, and leaves out internal ones and OUT arguments", () => {
    expect(rows("-- create function c(p text) returns void\n/* drop function g(); */ create function _in(p text) returns void as $$ $$; create function g(p_a text, out r int) as $$ create function b(p text) $$;"))
      .toEqual(["  g: { p_a: unknown };"]);
  });
  it("keeps what the committed file has from a migration not among them yet, never what they have changed since", () => {
    const ever = new Map();
    const fns = functionsOf([
      "create function f(p_a text) returns void as $$ $$; create function g(p_a text) returns void as $$ $$; create function h() returns int as $$ $$; create function old() returns int as $$ $$;",
      "drop function g(text); create function g(p_b text) returns void as $$ $$; drop function old();",
    ], ever);
    const kept = ahead("export type Rpcs = {\n  f: { p_a: unknown };\n  g: { p_a: unknown };\n  h: { p_min?: unknown };\n  mine: { p_id: unknown };\n  old: Record<string, never>;\n};\n", ever);
    expect([...kept.keys()]).toEqual(["h", "mine"]);
    expect(render(fns, kept).split("\n").filter((l: string) => l.startsWith("  ")))
      .toEqual(["  f: { p_a: unknown };", "  g: { p_b: unknown };", "  h: { p_min?: unknown };", "  mine: { p_id: unknown };"]);
  });
});

describe("a typed call", () => {
  it("is refused by the typecheck when the name or an argument is not the database's", () => {
    const calls: RpcCall[] = [
      ["customer_profile", { p_id: "c1", p_token: "t" }],
      // @ts-expect-error no such function
      ["customer_profil", { p_id: "c1", p_token: "t" }],
      // @ts-expect-error p_token is missing
      ["customer_profile", { p_id: "c1" }],
      // @ts-expect-error it takes no p_tok
      ["customer_profile", { p_id: "c1", p_token: "t", p_tok: "t" }],
    ];
    expect(calls).toHaveLength(4);
  });
  it("is refused as well when it names the visitor, or when its arguments are put together from parts", () => {
    const visitor: typeof forVisitor = (_req, ...call) => call;
    const req = new Request("https://micromobility.sa/"), who = { p_id: "c1", p_token: "t" }, old = { p_email: "a@b.sa", p_phone: "", p_old: 1 };
    const calls = (cid: string | null): RpcCall[] => [
      visitor(req, "promo_lookup", { p_code: "A", ...who }),
      // @ts-expect-error promo_lookup takes no p_tok
      visitor(req, "promo_lookup", { p_code: "A", p_tok: "t" }),
      builtCall("learn_track", { p_token: "t", ...(cid ? { p_cid: cid } : {}) }),
      // @ts-expect-error it takes no p_old, though that is there only at times
      builtCall("learn_track", { p_token: "t", ...(cid ? { p_old: cid } : {}) }),
      // @ts-expect-error customer_exists takes no p_old, which comes in with a variable
      builtCall("customer_exists", old),
      // @ts-expect-error nor with a spread
      visitor(req, ...builtCall("customer_exists", { ...old })),
      // @ts-expect-error p_phone is missing
      builtCall("customer_exists", { p_email: "a@b.sa" }),
    ];
    expect(calls("c1").map(([fn]) => fn)).toEqual(["promo_lookup", "promo_lookup", "learn_track", "learn_track", "customer_exists", "customer_exists", "customer_exists"]);
    expect(builtCall("learn_track", { p_token: "t", p_cid: "c1" })).toEqual(["learn_track", { p_token: "t", p_cid: "c1" }]);
  });
});
