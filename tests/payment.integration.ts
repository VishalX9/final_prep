import { createHmac, randomBytes, randomUUID, createHash } from "node:crypto";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { connect } from "../server/db/connect.js";
import { sessions, users, events, orders } from "../server/db/schema.js";
import { registerPayments } from "../server/payments/routes.js";
import { signed, type Gateway } from "../server/payments/razorpay.js";
import { createApp } from "../server/app.js";
const { db, pool } = await connect(true);
const end = new Error("rollback");
try {
  await db.transaction(async (tx) => {
    const [a, b] = await tx.insert(users).values([{}, {}]).returning();
    const sids = [randomUUID(), randomUUID()];
    await tx.insert(sessions).values(
      sids.map((v, i) => ({
        user_id: i ? b.id : a.id,
        digest: createHash("sha256").update(v).digest("base64url"),
        expires_at: new Date(Date.now() + 120000),
      })),
    );
    const secret = randomBytes(32).toString("hex"),
      hook = randomBytes(32).toString("hex");
    const mac = (key: string, msg: string) =>
      createHmac("sha256", key).update(msg).digest("hex");
    const p = {
      id: "pay_" + Date.now(),
      order_id: "order_" + Date.now(),
      currency: "INR",
      amount: 500,
      amount_refunded: 0,
      captured: false,
      status: "authorized",
    };
    let creates = 0;
    const g: Gateway = {
      key: "rzp_test_" + Date.now(),
      validCheckout: (m, s) => signed(secret, m, s),
      validWebhook: (m, s) => signed(hook, m, s),
      async request(path, data) {
        if (path === "orders") {
          creates++;
          return { id: p.order_id, ...(data as object) };
        }
        if (path === "payments/" + p.id) return p;
        if (path === "orders/" + p.order_id + "/payments")
          return { items: [p] };
        throw Error("unexpected path");
      },
    };
    const app = createApp(tx);
    registerPayments(app, tx, g);
    try {
      const post = (
        path: string,
        payload: object = {},
        i = 0,
        origin = "http://127.0.0.1:5173",
      ) =>
        app.inject({
          url: "/api/" + path,
          method: "POST",
          payload,
          headers: { origin, "x-prepp-user": i ? b.id : a.id },
          cookies: { prepp_sid: sids[i] },
        });
      const premium = (i = 0) =>
        app.inject({
          url: "/api/questions/q2",
          cookies: { prepp_sid: sids[i] },
        });
      assert.equal((await post("order", {}, 2)).statusCode, 401);
      assert.equal((await post("order", {}, 0, "null")).statusCode, 403);
      assert.equal((await post("order", { amount: 1 })).statusCode, 400);
      await tx
        .insert(orders)
        .values({
          provider: g.key,
          user_id: a.id,
          amount_minor: 49900,
          currency: "INR",
          request_key: randomUUID(),
          external_id: "order_old",
        });
      assert.equal((await post("order")).json().order_id, p.order_id);
      assert.equal((await post("order")).json().amount, 500);
      assert.equal(creates, 1);
      const callback = {
        razorpay_order_id: p.order_id,
        razorpay_payment_id: p.id,
        razorpay_signature: mac(secret, p.order_id + "|" + p.id),
      };
      assert.equal((await post("verify", callback, 1)).statusCode, 403);
      assert.equal(
        (
          await post("verify", {
            ...callback,
            razorpay_signature: "0".repeat(64),
          })
        ).statusCode,
        403,
      );
      assert.equal((await post("verify", callback)).statusCode, 202);
      assert.equal((await premium()).statusCode, 403);
      p.captured = true;
      p.status = "captured";
      p.amount = 100;
      assert.equal((await post("verify", callback)).statusCode, 503);
      assert.equal((await premium()).statusCode, 403);
      p.amount = 500;
      assert.equal((await post("verify", callback)).json().paid, true);
      assert.equal((await post("verify", callback)).json().paid, true);
      assert.equal((await premium()).statusCode, 200);
      assert.equal((await premium(1)).statusCode, 403);
      assert.equal((await post("order")).json().paid, true);
      const raw = JSON.stringify(
        {
          event: "refund.processed",
          payload: { refund: { entity: { payment_id: p.id } } },
        },
        null,
        2,
      );
      const id = randomUUID();
      const send = (payload = raw) =>
        app.inject({
          url: "/api/razorpay/webhook",
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-razorpay-signature": mac(hook, raw),
            "x-razorpay-event-id": id,
          },
          payload,
        });
      assert.equal((await send(raw + " ")).statusCode, 403);
      p.amount_refunded = 500;
      p.status = "refunded";
      assert.equal((await send()).statusCode, 200);
      assert.equal((await send()).statusCode, 200);
      assert.equal(
        (await tx.select().from(events).where(eq(events.event_id, id))).length,
        1,
      );
      assert.equal((await premium()).statusCode, 403);
      p.status = "captured";
      p.amount_refunded = 0;
      assert.equal((await post("verify", callback)).json().paid, false);
      assert.equal((await premium()).statusCode, 403);
      p.order_id += "B";
      p.id += "B";
      assert.equal((await post("order")).json().order_id, p.order_id);
      assert.equal((await post("check")).json().paid, true);
      const reset = { confirm: "reset-test-pass" };
      assert.equal((await post("test-pass/reset")).statusCode, 400);
      await post("test-pass/reset", reset, 1);
      assert.equal((await premium()).statusCode, 200);
      assert.equal((await post("test-pass/reset", reset)).json().paid, false);
      assert.equal((await post("check")).json().paid, false);
      assert.equal((await premium()).statusCode, 403);
      p.order_id += "C";
      assert.equal((await post("order")).json().order_id, p.order_id);
      g.validWebhook = undefined;
      assert.equal((await send()).statusCode, 503);
      throw end;
    } finally {
      await app.close();
    }
  });
} catch (e) {
  if (e !== end) throw e;
  console.log(
    "PASS: test gateway fixture, session, origin, order reuse, price, ownership, signatures, capture, replay, full refund, stale callback, missing webhook secret. Rolled back.",
  );
} finally {
  await pool.end();
}
