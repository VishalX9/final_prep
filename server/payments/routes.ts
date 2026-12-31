import type { FastifyInstance, FastifyRequest } from "fastify";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { z } from "zod";
import { sessionUser } from "../auth.js";
import { site } from "../config.js";
import { billing, hasPass } from "./service.js";
import { orderId, paymentId, type Gateway } from "./razorpay.js";

const callback = z
  .object({
    razorpay_order_id: orderId,
    razorpay_payment_id: paymentId,
    razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/i),
  })
  .strict();
const notification = z.object({
  event: z.string(),
  payload: z.object({
    payment: z.object({ entity: z.object({ id: paymentId }) }).optional(),
    refund: z
      .object({ entity: z.object({ payment_id: paymentId }) })
      .optional(),
  }),
});
export function registerPayments(
  app: FastifyInstance,
  db: NodePgDatabase,
  g: Gateway,
) {
  if (!site().local) throw Error("Test payments require development");
  const service = billing(db, g);
  app.register(
    async (r) => {
      r.setErrorHandler((e: Error & { statusCode?: number }, req, res) => {
        const status = e.statusCode ?? 503;
        return res
          .code(status >= 400 && status < 500 ? status : 503)
          .send({ error: "Unable to process payment" });
      });
      r.addHook("onRequest", async (_, res) => {
        res.header("Cache-Control", "private, no-store");
      });
      r.register(async (client) => {
        const account = new WeakMap<FastifyRequest, string>();
        client.addHook("preHandler", async (req, res) => {
          if (
            req.headers.origin !== "http://127.0.0.1:5173" ||
            req.headers["content-type"]?.split(";")[0] !== "application/json"
          )
            return res.code(403).send();
          const user = await sessionUser(db, req.cookies.prepp_sid);
          if (!user) return res.code(401).send();
          if (req.headers["x-prepp-user"] !== user.id)
            return res.code(403).send();
          account.set(req, user.id);
        });
        client.post("/test-pass/reset", async (req, res) => {
          if (
            !z
              .object({ confirm: z.literal("reset-test-pass") })
              .strict()
              .safeParse(req.body).success
          )
            return res.code(400).send();
          return service.resetTestPass(account.get(req)!);
        });
        client.post("/order", async (req, res) => {
          if (!z.object({}).strict().safeParse(req.body).success)
            return res.code(400).send();
          const result = await service.checkout(account.get(req)!);
          return res.code(result.pending ? 202 : 200).send(result);
        });
        client.post("/check", async (req) =>
          service.reconcile(account.get(req)!),
        );
        client.post("/verify", async (req, res) => {
          const parsed = callback.safeParse(req.body);
          if (!parsed.success) return res.code(400).send();
          const uid = account.get(req)!,
            b = parsed.data;
          const order = await service.find(b.razorpay_order_id, uid);
          if (
            !order ||
            !g.validCheckout(
              order.external_id + "|" + b.razorpay_payment_id,
              b.razorpay_signature,
            )
          )
            return res.code(403).send();
          await service.settle(
            order,
            await service.fetchPayment(b.razorpay_payment_id),
          );
          const paid = await hasPass(db, uid);
          return res.code(paid ? 200 : 202).send({ paid });
        });
      });
      r.register(async (webhook) => {
        webhook.removeContentTypeParser("application/json");
        webhook.addContentTypeParser(
          "application/json",
          { parseAs: "buffer" },
          (_req, raw, done) => done(null, raw),
        );
        webhook.post(
          "/razorpay/webhook",
          { bodyLimit: 262144 },
          async (req, res) => {
            if (!g.validWebhook) return res.code(503).send();
            const raw = req.body,
              signature = req.headers["x-razorpay-signature"],
              id = req.headers["x-razorpay-event-id"];
            if (
              !Buffer.isBuffer(raw) ||
              typeof signature !== "string" ||
              !g.validWebhook(raw, signature)
            )
              return res.code(403).send();
            if (typeof id !== "string" || !id || id.length > 180)
              return res.code(400).send();
            let data;
            try {
              data = notification.parse(JSON.parse(raw.toString()));
            } catch {
              return res.code(400).send();
            }
            const kind = data.event;
            if (
              ![
                "payment.captured",
                "payment.authorized",
                "payment.failed",
                "order.paid",
                "payment.refunded",
                "refund.processed",
              ].includes(kind)
            )
              return { ignored: true };
            const pid =
              data.payload.payment?.entity.id ??
              data.payload.refund?.entity.payment_id;
            if (!pid) return res.code(400).send();
            const p = await service.fetchPayment(pid),
              order = await service.find(p.order_id);
            if (!order) return { ignored: true };
            if (
              (kind === "payment.captured" || kind === "order.paid") &&
              !p.captured &&
              p.status !== "refunded"
            )
              return res.code(503).send();
            if (
              kind.includes("refund") &&
              !p.amount_refunded &&
              p.status !== "refunded"
            )
              return res.code(503).send();
            await service.settle(order, p, { id, kind });
            return { ok: true };
          },
        );
      });
    },
    { prefix: "/api" },
  );
}
