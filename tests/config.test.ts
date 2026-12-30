import test from "node:test";
import assert from "node:assert/strict";
import { site } from "../server/config.js";

test("hosted config refuses implicit or insecure origins", async () => {
  for (const APP_ORIGIN of [
    undefined,
    "http://localhost",
    "https://example.org/path",
  ])
    assert.throws(() => site({ APP_ENV: "production", APP_ORIGIN }));
  assert.equal(
    site({ APP_ENV: "staging", APP_ORIGIN: "https://example.org" }).redirect,
    "https://example.org/api/auth/google/callback",
  );
});
