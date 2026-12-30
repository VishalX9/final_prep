// Explicit opt-in: creates one unpaid Razorpay Test Mode order, rolls back local rows.
import { connect } from "../server/db/connect.js";
import { users } from "../server/db/schema.js";
import { sandbox, providerOrder } from "../server/payments/razorpay.js";
import { billing } from "../server/payments/service.js";
import assert from "node:assert/strict";
const { db, pool } = await connect(true);
const end = new Error();
try {
  await db.transaction(async (tx) => {
    const [user] = await tx.insert(users).values({}).returning();
    const g = sandbox(),
      service = billing(tx, g);
    const order = await service.checkout(user.id);
    if (!("order_id" in order)) throw Error();
    const remote = providerOrder.parse(
      await g.request("orders/" + order.order_id),
    );
    assert.equal(remote.amount, 49900);
    assert.equal(remote.currency, "INR");
    assert.equal(remote.id, order.order_id);
    console.log("Razorpay test order created and retrieved: INR 499");
    assert.deepEqual(await service.checkout(user.id),order);
    assert.equal((await service.reconcile(user.id)).paid, false);
    console.log("Same order reused. No payments, no pass.");
    throw end;
  });
} catch (e) {
  if (e !== end) {
    console.error("Sandbox test failed", e instanceof Error ? e.name : "");
    process.exitCode = 1;
  } else console.log("Neon development test rows rolled back");
} finally {
  await pool.end();
}
