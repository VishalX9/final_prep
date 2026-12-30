import limiter from "@fastify/rate-limit";
import type { FastifyInstance } from "fastify";
import { site } from "./config.js";
export function secure(app: FastifyInstance) {
  const config = site();
  app.register(limiter, {
    max: 300,
    timeWindow: 60000,
    cache: 10000,
    keyGenerator: (req) => req.ip,
  });
  app.addHook("onRequest", async (req, res) => {
    res
      .header("X-Content-Type-Options", "nosniff")
      .header("Referrer-Policy", "strict-origin-when-cross-origin")
      .header("X-Frame-Options", "DENY");
    if (!config.local) {
      res.header("Strict-Transport-Security", "max-age=31536000");
      if (req.headers.host !== new URL(config.origin).host)
        return res.code(403).send();
    }
    if (req.url.startsWith("/api/"))
      res.header("Cache-Control", "private, no-store");
    if (!config.local && !req.url.startsWith("/api/study/"))
      res.header(
        "Content-Security-Policy",
        "default-src 'self'; frame-src https://www.youtube-nocookie.com; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      );
  });
  app.addHook("onSend", async (req, res, payload) => {
    if (res.statusCode === 503) {
      res.header("Retry-After", "5").header("Cache-Control", "no-store");
    }
    return payload;
  });
  app.addHook("onResponse", async (req, res) => {
    if (res.statusCode >= 500 || res.elapsedTime > 2500)
      console.warn(
        JSON.stringify({
          request: req.id,
          route: req.routeOptions.url,
          status: res.statusCode,
          ms: Math.round(res.elapsedTime),
        }),
      );
  });
  app.setErrorHandler((err: Error & { statusCode?: number }, _, reply) =>
    reply
      .code(err.statusCode && err.statusCode < 500 ? err.statusCode : 503)
      .send({ error: "Request unavailable" }),
  );
}
