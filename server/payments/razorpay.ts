import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const price = { amount: 49900, currency: "INR" } as const;
export const orderId = z.string().regex(/^order_[A-Za-z0-9]{1,64}$/);
export const paymentId = z.string().regex(/^pay_[A-Za-z0-9]{1,64}$/);
export const providerOrder = z.object({
  id: orderId,
  receipt: z.string(),
  amount: z.number(),
  currency: z.string(),
});
export const providerPayment = z.object({
  id: paymentId,
  order_id: orderId,
  amount: z.number(),
  currency: z.string(),
  status: z.string(),
  captured: z.boolean(),
  amount_refunded: z.number().int().nonnegative(),
});
export type Payment = z.infer<typeof providerPayment>;
export interface Gateway {
  key: string;
  request: (path: string, data?: unknown) => Promise<unknown>;
  validCheckout: (message: string, signature: string) => boolean;
  validWebhook?: (raw: Buffer, signature: string) => boolean;
}
export function signed(
  secret: string,
  data: string | Buffer,
  signature: string,
) {
  if (!/^[0-9a-f]{64}$/i.test(signature)) return false;
  return timingSafeEqual(
    createHmac("sha256", secret).update(data).digest(),
    Buffer.from(signature, "hex"),
  );
}
export function sandbox(): Gateway {
  const {
    RAZORPAY_KEY_ID: key,
    RAZORPAY_KEY_SECRET: secret,
    RAZORPAY_WEBHOOK_SECRET: hook,
  } = process.env;
  if (
    process.env.NEON_BRANCH_ID !== "br-snowy-rice-bsii1fxc" ||
    process.env.NEON_BRANCH !== "development" ||
    !key ||
    !/^rzp_test_[A-Za-z0-9]+$/.test(key) ||
    !secret
  )
    throw Error("Development and Razorpay Test Mode required");
  return {
    key,
    validCheckout: (msg, sig) => signed(secret, msg, sig),
    validWebhook: hook ? (raw, sig) => signed(hook, raw, sig) : undefined,
    async request(path, data) {
      const r = await fetch("https://api.razorpay.com/v1/" + path, {
        method: data ? "POST" : "GET",
        headers: {
          Authorization:
            "Basic " + Buffer.from(key + ":" + secret).toString("base64"),
          "Content-Type": "application/json",
        },
        body: data ? JSON.stringify(data) : undefined,
        signal: AbortSignal.timeout(12000),
        redirect: "error",
      });
      if (!r.ok) {
        await r.body?.cancel();
        console.error("Razorpay test request failed", r.status);
        throw Error("Gateway unavailable");
      }
      return r.json();
    },
  };
}
