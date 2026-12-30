import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";
import { registerAuth, googleProvider } from "../server/auth.js";
import { connect } from "../server/db/connect.js";
import { sessions } from "../server/db/schema.js";
import { eq } from "drizzle-orm";
const { db, pool } = await connect(true);
const origin = "http://127.0.0.1:5173";
const headers = { host: new URL(origin).host, origin };
const rollback = new Error("rollback");
try {
  await db.transaction(async (tx) => {
    const app = createApp(tx);
    let subject = randomUUID();
    let email: string | null = null;
    process.env.PREPP_ADMIN_EMAIL = randomUUID() + "@gmail.com";
    // Substitute only Google's authorization-code exchange inside this rollback-only test.
    registerAuth(app, tx, {
      ...googleProvider(),
      exchange: async () => ({
        subject,
        name: "Session test",
        email,
        picture: null,
      }),
    });
    try {
      const login = async () => {
        const start = await app.inject({ url: "/api/auth/google", headers });
        const google = new URL(start.headers.location!);
        assert.equal(google.hostname, "accounts.google.com");
        assert.equal(google.searchParams.get("code_challenge_method"), "S256");
        assert.ok(google.searchParams.get("nonce"));
        const flow = start.cookies[0];
        assert.ok(flow.httpOnly);
        const callback = (state: string) =>
          app.inject({
            url: "/api/auth/google/callback",
            headers,
            cookies: { prepp_flow: flow.value },
            query: { state, code: "test" },
          });
        const rejected = await callback("invalid");
        assert.equal(rejected.headers.location, "/?login=failed");
        const result = await callback(google.searchParams.get("state")!);
        assert.equal(result.headers.location, "/#dashboard");
        const sid = result.cookies.find((c) => c.name === "prepp_sid")!;
        assert.ok(sid.httpOnly);
        return { prepp_sid: sid.value };
      };
      let cookies = await login();
      const session = async () =>
        (
          await app.inject({ url: "/api/auth/session", cookies, headers })
        ).json().user;
      const student = await session();
      assert.equal(student.role, "student");
      assert.equal(
        (await app.inject({ url: "/api/questions/q2", cookies, headers }))
          .statusCode,
        403,
      );
      const logout = (origin: string) =>
        app.inject({
          method: "POST",
          url: "/api/auth/logout",
          cookies,
          headers: { ...headers, origin },
        });
      assert.equal((await logout("null")).statusCode, 403);
      assert.equal((await logout(origin)).statusCode, 200);
      assert.equal(await session(), null);
      cookies = await login();
      assert.equal((await session()).id, student.id);
      await tx
        .update(sessions)
        .set({ expires_at: new Date(0) })
        .where(eq(sessions.user_id, student.id));
      assert.equal(await session(), null);
      const { users } = await import("../server/db/schema.js");
      const [admin] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, "admin"))
        .limit(1);
      if (!admin) {
        subject = randomUUID();
        email = process.env.PREPP_ADMIN_EMAIL.toUpperCase();
        cookies = await login();
        const owner = await session();
        assert.equal(owner.role, "admin");
        assert.equal(
          (
            await app.inject({
              url: "/api/admin/overview",
              cookies,
              headers: { ...headers, "x-prepp-user": owner.id },
            })
          ).statusCode,
          200,
        );
        assert.equal(
          (await app.inject({ url: "/api/questions/q2", cookies, headers }))
            .statusCode,
          200,
        );
        cookies = await login();
        assert.equal((await session()).id, owner.id);
        assert.equal((await session()).role, "admin");
        subject = randomUUID();
        email = "other-" + email;
        cookies = await login();
        assert.equal((await session()).role, "student");
        assert.equal(
          (await app.inject({ url: "/api/questions/q2", cookies, headers }))
            .statusCode,
          403,
        );
        console.log(
          "PASS: verified owner, admin access, premium access, returning owner, different student",
        );
      }
      throw rollback;
    } finally {
      await app.close();
    }
  });
} catch (e) {
  if (e !== rollback) throw e;
  console.log(
    "PASS: state, account reuse, student access, logout, expiration. Rolled back.",
  );
} finally {
  await pool.end();
}
