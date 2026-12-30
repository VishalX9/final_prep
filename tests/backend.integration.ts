import { randomUUID, createHash } from "node:crypto";
import assert from "node:assert/strict";
import { connect } from "../server/db/connect.js";
import { users, sessions } from "../server/db/schema.js";
import { createApp } from "../server/app.js";
import { registerAuth } from "../server/auth.js";
import { serve } from "../server/host.js";
import { site } from "../server/config.js";
const { db, pool } = await connect(true);
const rollback = new Error("rollback");
const origin = site().origin;
try {
  await db.transaction(async (tx) => {
    const [student, admin] = await tx
      .insert(users)
      .values([{ role: "student" }, { role: "admin" }])
      .returning();
    const studentSid = randomUUID(),
      adminSid = randomUUID();
    await tx.insert(sessions).values(
      [
        [studentSid, student.id],
        [adminSid, admin.id],
      ].map(([sid, user_id]) => ({
        digest: createHash("sha256").update(sid).digest("base64url"),
        user_id,
        expires_at: new Date(Date.now() + 600000),
      })),
    );
    const app = createApp(tx);
    registerAuth(app, tx);
    serve(app);
    const call = (
      url: string,
      payload?: object,
      asAdmin = false,
      headers: Record<string, string> = {},
    ) => {
      const id = asAdmin ? admin.id : student.id;
      return app.inject({
        url: "/api/" + url,
        method: payload ? "POST" : "GET",
        cookies: { prepp_sid: asAdmin ? adminSid : studentSid },
        headers: {
          host: new URL(origin).host,
          origin,
          "x-prepp-user": id,
          "x-prepp-profile": id,
          ...headers,
        },
        payload,
      });
    };
    try {
      assert.equal((await app.inject("/")).statusCode, 200);
      assert.equal(
        (await app.inject("/admin")).headers.location,
        "/api/admin-view",
      );
      assert.equal((await app.inject("/api/admin-view")).statusCode, 401);
      assert.equal((await call("admin-view")).statusCode, 403);
      const panel = await call("admin-view", undefined, true);
      assert.equal(panel.statusCode, 200);
      assert.match(String(panel.headers["content-type"]), /text\/html/);
      assert.equal(
        (await call("admin/analytics", undefined, true)).statusCode,
        200,
      );
      assert.equal(
        (await app.inject("/server/private/v24/track.js")).statusCode,
        404,
      );
      assert.equal((await call("auth/session")).json().user.id, student.id);
      const list = (await call("catalog")).json().lessons as {
        topic: string;
        free: boolean;
        session: number;
      }[];
      for (const topic of new Set(list.map((l) => l.topic))) {
        const items = list.filter((l) => l.topic === topic);
        assert.deepEqual(
          items.filter((l) => l.free),
          items.slice(0, 2),
        );
      }
      for (const n of [31, 1, 23, 24])
        assert.equal((await call("lessons/session-" + n)).statusCode, 200);
      for (const n of [2, 25])
        assert.equal((await call("lessons/session-" + n)).statusCode, 403);
      assert.equal((await call("admin/overview")).statusCode, 403);
      assert.equal(
        (await call("admin/overview", undefined, true)).statusCode,
        200,
      );
      const cmd = (c: object) => call("admin/commands", c, true);
      assert.equal((await call("study/track.js")).statusCode, 403);
      assert.equal(
        (await call("me/activity", { lesson: "session-2" })).statusCode,
        403,
      );
      assert.equal(
        (
          await call("me/activity", {
            lesson: "session-31",
            resource: "watch-31-0",
            seconds: 81,
            completed: true,
          })
        ).statusCode,
        200,
      );
      const attempt = { choice: 0, requestId: randomUUID() };
      await call("questions/q0/answer", attempt);
      await call("questions/q0/answer", attempt);
      const stats = (await call("me/progress")).json();
      assert.equal(stats.resources, 1);
      assert.equal(stats.history.length, 1);
      assert.equal(stats.positions[0].seconds, 81);
      assert.equal(stats.resume, "session-31");
      assert.equal(
        (
          await cmd({
            action: "student",
            user: student.id,
            accessUntil: new Date(Date.now() + 600000).toISOString(),
          })
        ).statusCode,
        200,
      );
      assert.equal((await call("study/index.html")).statusCode, 200);
      assert.equal(
        (
          await call("study/scan-1.mp4", undefined, false, {
            range: "bytes=0-9",
          })
        ).statusCode,
        206,
      );
      assert.equal((await call("study/sql-guide.pdf")).statusCode, 200);
      const stamp = Date.now();
      const sync = (offset: number, value: string) =>
        call("study-sync", [
          {
            field: "draft_lesson-31",
            stamp: stamp + offset + "-abcd",
            payload: JSON.stringify(value),
          },
        ]);
      assert.equal((await sync(0, "one")).json().saved, true);
      assert.equal((await sync(-1, "old")).json().unchanged, 1);
      const before = (await call("study-sync?since=-1")).json().at(-1);
      assert.equal(before.payload, '"one"');
      await sync(1, "two");
      assert.equal(
        (await call("study-sync?since=" + before.revision)).json().length,
        1,
      );
      assert.equal(
        (await call("study-sync?since=-1", undefined, true)).json().length,
        0,
      );
      assert.equal(
        (await cmd({ action: "student", user: student.id, accessUntil: null }))
          .statusCode,
        200,
      );
      assert.equal((await call("study/index.html")).statusCode, 403);
      const slug = "test-" + randomUUID();
      const road = (
        await cmd({
          action: "roadmap",
          slug,
          title: "Test",
        })
      ).json().target;
      const version = (
        await cmd({ action: "draft", roadmap: road, version: 1 })
      ).json().target;
      const module = (
        await cmd({ action: "module", version, title: "Test", position: 1 })
      ).json().target;
      assert.equal((await cmd({ action: "publish", version })).statusCode, 409);
      assert.equal(
        (
          await cmd({
            action: "place",
            lesson: "session-31",
            module,
            position: 1,
          })
        ).statusCode,
        200,
      );
      assert.equal((await cmd({ action: "publish", version })).statusCode, 200);
      assert.equal(
        (await call("catalog?roadmap=" + slug)).json().lessons.length,
        1,
      );
      assert.equal(
        (await call("admin/list/students", undefined, true)).statusCode,
        200,
      );
      assert.equal((await call("me/name", { name: "Tester" })).statusCode, 200);
      assert.equal((await call("me")).json().user.name, "Tester");
      assert.equal(
        (
          await call("progress", {
            key: "session-31",
            value: true,
            stamp: "0000000000001-abcd",
          })
        ).statusCode,
        200,
      );
      assert.equal(
        (
          await call("progress", {
            key: "session-31",
            value: false,
            stamp: "0000000000000-abcd",
          })
        ).json().unchanged,
        1,
      );
      assert.ok((await call("progress")).json().includes("session-31"));

      assert.equal(
        (await call("admin/list/audit", undefined, true)).json().length >= 6,
        true,
      );
      assert.equal(
        (await cmd({ action: "student", user: student.id, disabled: true }))
          .statusCode,
        200,
      );
      assert.equal((await call("auth/session")).json().user, null);
      for (let i = 0; i < 16; i++) {
        const r = await call("auth/google");
        assert.equal(r.statusCode, i < 15 ? 302 : 429);
      }
      throw rollback;
    } finally {
      await app.close();
    }
  });
} catch (e) {
  if (e !== rollback) throw e;
  console.log(
    "PASS: roles, access, protected files, topic previews, profiles, progress, stale updates, audit, publishing and suspension. Rolled back.",
  );
} finally {
  await pool.end();
}
