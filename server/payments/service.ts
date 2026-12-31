import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { z } from "zod";
import { orders, payments, events, entitlements } from "../db/schema.js";
import {
  price,
  providerOrder,
  providerPayment,
  paymentId,
  type Gateway,
  type Payment,
} from "./razorpay.js";

export const product = "placement-pass:test";
type Order = typeof orders.$inferSelect;
export async function hasPass(db: NodePgDatabase, uid: string) {
  const [pass] = await db
    .select({ id: orders.id })
    .from(orders)
    .innerJoin(entitlements, eq(orders.id, entitlements.order_id))
    .where(
      and(
        eq(orders.user_id, uid),
        eq(entitlements.product, product),
        isNull(entitlements.revoked_at),
        inArray(orders.status, ["paid", "partially_refunded"]),
      ),
    )
    .limit(1);
  return !!pass;
}
export function billing(db: NodePgDatabase, g: Gateway) {
  if (!g.key.startsWith("rzp_test_")) throw Error("Only test keys allowed");
  async function find(external: string, uid?: string) {
    const [order] = await db
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.provider, g.key),
          eq(orders.external_id, external),
          uid ? eq(orders.user_id, uid) : undefined,
        ),
      );
    return order;
  }
  async function checkout(uid: string) {
    // Reserve before contacting Razorpay. Concurrent callers share the same receipt.
    const reservation = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${uid},1))`,
      );
      if (await hasPass(tx, uid)) return null;
      const [pending] = await tx
        .select()
        .from(orders)
        .where(
          and(
            eq(orders.provider, g.key),
            eq(orders.user_id, uid),
            eq(orders.amount_minor, price.amount),
            eq(orders.currency, price.currency),
            inArray(orders.status, ["pending", "authorized"]),
          ),
        )
        .orderBy(desc(orders.created_at))
        .limit(1);
      if (pending) return { order: pending, fresh: false };
      const [order] = await tx
        .insert(orders)
        .values({
          provider: g.key,
          user_id: uid,
          amount_minor: price.amount,
          currency: price.currency,
          request_key: randomUUID(),
          created_at: sql`clock_timestamp()`,
        })
        .returning();
      return { order, fresh: true };
    });
    if (!reservation) return { paid: true };
    const { order, fresh } = reservation;
    if (order.status === "authorized") return { pending: true };
    let external = order.external_id;
    if (!external) {
      const receipt = order.request_key;
      if (!fresh && Date.now() - order.created_at.getTime() < 30000)
        return { pending: true };
      // Recover an ambiguous timeout by receipt without creating another remote order.
      const remote = fresh
        ? providerOrder.parse(await g.request("orders", { ...price, receipt }))
        : z
            .object({ items: z.array(providerOrder) })
            .parse(
              await g.request("orders?receipt=" + encodeURIComponent(receipt)),
            )
            .items.find((o) => o.receipt === receipt);
      if (!remote) {
        if (Date.now() - order.created_at.getTime() > 300000)
          await db
            .update(orders)
            .set({ status: "failed" })
            .where(and(eq(orders.id, order.id), isNull(orders.external_id)));
        return { pending: true };
      }
      if (
        remote.amount !== price.amount ||
        remote.currency !== price.currency ||
        remote.receipt !== receipt
      )
        throw Error("Order mismatch");
      external = remote.id;
      await db
        .update(orders)
        .set({ external_id: external })
        .where(eq(orders.id, order.id));
    }
    return { key: g.key, order_id: external, ...price };
  }
  async function fetchPayment(id: string) {
    const p = providerPayment.parse(
      await g.request("payments/" + paymentId.parse(id)),
    );
    if (p.id !== id) throw Error("Payment mismatch");
    return p;
  }
  async function settle(
    order: Order,
    p: Payment,
    event?: { id: string; kind: string },
  ) {
    if (
      p.order_id !== order.external_id ||
      p.amount !== order.amount_minor ||
      p.currency !== order.currency ||
      p.currency !== price.currency ||
      p.amount_refunded > p.amount
    )
      throw Error("Payment mismatch");
    const status =
      p.status === "refunded" || p.amount_refunded === p.amount
        ? "refunded"
        : p.captured && p.status === "captured"
          ? p.amount_refunded
            ? "partially_refunded"
            : "paid"
          : p.status === "authorized"
            ? "authorized"
            : p.status === "failed"
              ? "failed"
              : "pending";
    await db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, order.id))
        .for("update");
      const [prior] = await tx
        .select()
        .from(payments)
        .where(
          and(eq(payments.provider, g.key), eq(payments.external_id, p.id)),
        );
      if (prior && prior.order_id !== order.id) throw Error("Wrong order");
      if (event) {
        const inserted = await tx
          .insert(events)
          .values({
            provider: g.key,
            event_id: event.id,
            kind: event.kind,
            processed_at: new Date(),
          })
          .onConflictDoNothing()
          .returning();
        if (!inserted.length) return;
      }
      const terminal = ["paid", "partially_refunded", "refunded"];
      const stale =
        prior &&
        (prior.status === "refunded" ||
          prior.status === "disputed" ||
          (terminal.includes(prior.status) && !terminal.includes(status)) ||
          (prior.status === "partially_refunded" && status === "paid"));
      const [record] = await tx
        .insert(payments)
        .values({
          order_id: order.id,
          provider: g.key,
          external_id: p.id,
          status,
        })
        .onConflictDoUpdate({
          target: [payments.provider, payments.external_id],
          set: { status: stale ? prior.status : status },
          setWhere: eq(payments.order_id, order.id),
        })
        .returning();
      if (!record) throw Error("Conflicting payment");
      if (event)
        await tx
          .update(events)
          .set({ payment_id: record.id })
          .where(
            and(eq(events.provider, g.key), eq(events.event_id, event.id)),
          );
      if (
        stale ||
        current.status === "refunded" ||
        current.status === "disputed"
      )
        return;
      if (
        terminal.includes(current.status) &&
        (!prior || !terminal.includes(prior.status))
      )
        return;
      if (status === "pending") return;
      // Failed attempts leave the Razorpay order reusable.
      await tx
        .update(orders)
        .set({ status: status === "failed" ? "pending" : status })
        .where(eq(orders.id, order.id));
      if (status === "refunded")
        await tx
          .update(entitlements)
          .set({ revoked_at: new Date() })
          .where(
            and(
              eq(entitlements.order_id, order.id),
              eq(entitlements.product, product),
            ),
          );
      else if (status === "paid" || status === "partially_refunded")
        await tx
          .insert(entitlements)
          .values({ order_id: order.id, product })
          .onConflictDoNothing();
    });
  }
  async function reconcile(uid: string) {
    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.provider, g.key), eq(orders.user_id, uid)))
      .orderBy(desc(orders.created_at))
      .limit(1);
    if (order?.external_id && order.status !== "refunded") {
      const { items } = z
        .object({ items: z.array(providerPayment) })
        .parse(await g.request("orders/" + order.external_id + "/payments"));
      for (const p of items) await settle(order, p);
    }
    return { paid: await hasPass(db, uid) };
  }
  // Repeat a simulation without deleting financial history or changing account roles.
  async function resetTestPass(uid: string) {
    const ownOrders = db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.user_id, uid), eq(orders.provider, g.key)));
    await db
      .update(entitlements)
      .set({ revoked_at: new Date() })
      .where(
        and(
          eq(entitlements.product, product),
          isNull(entitlements.revoked_at),
          inArray(entitlements.order_id, ownOrders),
        ),
      );
    return { paid: await hasPass(db, uid) };
  }
  return { checkout, find, fetchPayment, settle, reconcile, resetTestPass };
}
