import { test } from "node:test";
import assert from "node:assert/strict";
import { persist, flush } from "../src/progress.js";
import { createApp } from "../server/app.js";
import type { DB } from "../server/access.js";

test("database outages return retryable errors without leaking details", async (t) => {
  const db = {
    select() {
      throw Error("sensitive database error");
    },
  } as unknown as DB;
  const app = createApp(db);
  t.after(() => app.close());
  for (const path of [
    "ready",
    "catalog",
    "questions/q0",
    "study/content.js",
    "admin/overview",
  ]) {
    const r = await app.inject({
      url: "/api/" + path,
      cookies: { prepp_sid: "expired" },
    });
    assert.equal(r.statusCode, 503);
    assert.equal(r.headers["retry-after"], "5");
    assert.doesNotMatch(r.body, /sensitive|password|select/i);
  }
  assert.equal((await app.inject("/api/health")).statusCode, 200);
});

test("offline progress survives failed requests and replay is scoped to the original account", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const store: Record<string, string> = {};
  Object.defineProperties(store, {
    setItem: {
      value: (k: string, v: string) => {
        store[k] = v;
      },
    },
    getItem: { value: (k: string) => store[k] },
    removeItem: {
      value: (k: string) => {
        delete store[k];
      },
    },
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: store,
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  let status = 503;
  const seen: string[] = [];
  t.mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => {
    const { key } = JSON.parse(String(init.body));
    seen.push(new Headers(init.headers).get("X-Prepp-User") + ":" + key);
    return Response.json(
      { unchanged: key === "saveq1" ? 1 : 0 },
      { status: status === 200 && key === "saveq0" ? 403 : status },
    );
  });
  for (const key of ["saveq0", "saveq1", "session-31"])
    await assert.rejects(
      persist("a", { key, value: true, stamp: Date.now() + "-abc" }),
    );
  status = 401;
  await assert.rejects(flush("a"));
  assert.equal(Object.keys(store).length, 3);
  seen.length = 0;
  status = 200;
  await flush("b");
  assert.deepEqual(seen, []);
  assert.equal(await flush("a"), true);
  assert.deepEqual(seen, ["a:saveq0", "a:saveq1", "a:session-31"]);
  assert.equal(
    Object.keys(store).filter((k) => k.startsWith("prepp-conflict:a:")).length,
    2,
  );
  await flush("a");
  assert.equal(seen.length, 3);
});
