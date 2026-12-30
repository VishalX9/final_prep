import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import send from "@fastify/send";
import { resolve } from "node:path";
export async function file(
  req: FastifyRequest,
  res: FastifyReply,
  root: string,
  name: string,
) {
  const result = await send(req.raw, name, {
    root: resolve(root),
    dotfiles: "deny",
    index: false,
    cacheControl: false,
  });
  if (result.type !== "file") {
    result.stream?.destroy();
    return res.code(result.statusCode === 416 ? 416 : 404).send();
  }
  return res
    .headers(result.headers)
    .code(result.statusCode)
    .send(result.stream);
}
export function serve(app: FastifyInstance) {
  app.get("/dashboard", async (_, res) => res.redirect("/#dashboard"));
  app.get("/", (req, res) => file(req, res, "dist", "index.html"));
  app.get<{ Params: { name: string } }>("/assets/:name", (req, res) => {
    if (!/^[a-zA-Z0-9_-]+\.(js|css|woff2|svg)$/.test(req.params.name))
      return res.code(404).send();
    return file(
      req,
      res.header("Cache-Control", "public, max-age=31536000, immutable"),
      "dist/assets",
      req.params.name,
    );
  });
}
