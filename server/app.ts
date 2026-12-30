import { file } from "./host.js";
import { admin } from "./admin.js";
import { study } from "./study.js";
import { accountRoutes } from "./account.js";
import { syncRoutes } from "./sync.js";
import { secure } from "./security.js";
import { permissions, roadmap } from "./access.js";
import cookie from "@fastify/cookie";
import { learning } from "./learning.js";
import Fastify from "fastify";
import { z } from "zod";
import catalog from "./catalog.json" with { type: "json" };
export function createApp(
  db?: import("drizzle-orm/node-postgres").NodePgDatabase,
  grant?: () => { id: string; until: number } | undefined,
  vite = false,
) {
  const app = Fastify({
    bodyLimit: 4096,
    requestTimeout: 30000,
    connectionTimeout: 60000,
    trustProxy:
      process.env.TRUSTED_PROXY_CIDRS?.split(",")
        .map((x) => x.trim())
        .filter(Boolean) ?? false,
  });
  if (db) secure(app);
  app.register(cookie);
  if (db) {
    const access = permissions(db, grant);
    // The session cookie is scoped to /api. Check it there before sending HTML.
    for (const path of ["/admin", "/admin/"])
      app.get(path, async (_, res) =>
        res.header("Cache-Control", "no-store").redirect("/api/admin-view"),
      );
    app.get("/api/admin-view", async (req, res) => {
      const user = await access.account(req);
      if (user?.role !== "admin")
        return res
          .code(user ? 403 : 401)
          .type("text/html")
          .send(
            '<title>Prepp</title><p>Administrator sign-in required.</p><a href="/">Return to Prepp</a>',
          );
      return file(req, res, vite ? "." : "dist", "index.html");
    });
    app.register(async (routes) => admin(routes, db, access));
    app.register(async (routes) => accountRoutes(routes, db, access));
    app.register(async (routes) => syncRoutes(routes, db, access));
    app.register(async (routes) => study(routes, access));
    app.get("/api/health", async () => ({ ok: true }));
    app.get("/api/ready", async (_, res) => {
      const lessons = await roadmap(db);
      return res
        .code(lessons.length ? 200 : 503)
        .send({ ready: !!lessons.length });
    });
    app.register(async (routes) => learning(routes, db, grant));
    return app;
  }
  const questions = catalog.topics.flatMap((t) => t.items);
  app.get("/api/catalog", async () => ({
    lessons: catalog.lessons,
    topics: catalog.topics.map(({ topic, items }) => ({
      topic,
      items: items.map(({ sample, ...info }) => ({ ...info, free: !!sample })),
    })),
  }));
  app.get<{ Params: { id: string } }>(
    "/api/questions/:id",
    async (req, res) => {
      const q = questions.find((x) => x.id === req.params.id);
      if (!q?.sample)
        return res.code(q ? 403 : 404).send({ error: "Unavailable" });
      const { prompt, options } = q.sample;
      return { prompt, options };
    },
  );
  app.post<{ Params: { id: string } }>(
    "/api/questions/:id/answer",
    async (req, res) => {
      const q = questions.find((x) => x.id === req.params.id);
      if (!q?.sample)
        return res.code(q ? 403 : 404).send({ error: "Unavailable" });
      const input = z
        .object({ choice: z.number().int().min(0).lt(q.sample.options.length) })
        .safeParse(req.body);
      if (!input.success)
        return res.code(400).send({ error: "Invalid choice" });
      return {
        correct: input.data.choice === q.sample.answer,
        solution: q.sample.solution,
      };
    },
  );
  return app;
}
