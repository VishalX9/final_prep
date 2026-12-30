import { studyScript } from "./study-content.js";
import type { DB } from "./access.js";
import { readFileSync, readdirSync } from "node:fs";
import type { FastifyInstance } from "fastify";
import { file } from "./host.js";
import type { Access } from "./access.js";
const root = "server/private/v24";
const assets = new Set(
  readdirSync(root).filter((n) =>
    /^[\w-]+\.(js|css|wasm|woff2|pdf|zip|webm|mp4|txt)$/.test(n),
  ),
);
// The standalone study document does not inherit the app stylesheet.
const studyFonts = new Map<string, string>();
const faces = [400, 500, 600].map((weight) => {
  const name = `ibm-plex-sans-latin-${weight}-normal.woff2`;
  studyFonts.set(name, "node_modules/@fontsource/ibm-plex-sans/files");
  return `@font-face{font-family:"IBM Plex Sans";font-weight:${weight};font-display:swap;src:url("${name}")}`;
});
const html = readFileSync(root + "/index.html", "utf8").replace(
  "<body ",
  `<style>
    ${faces.join("\n")}
    body, body * {
      font-family:"IBM Plex Sans",sans-serif !important;
      font-variant-numeric:tabular-nums !important;
    }
    body h1, body h2, body .brand {font-weight:600}
  </style><body `,
);
export function study(app: FastifyInstance, access: Access, db: DB) {
  app.get<{ Params: { name: string } }>(
    "/api/study/:name",
    async (req, res) => {
      if (!(await access.full(req))) return res.code(403).send();
      const name = req.params.name;
      if (name === "index.html") {
        const account = await access.account(req);
        if (!account) return res.code(401).send();
        return res
          .header(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://www.youtube.com https://s.ytimg.com; frame-src https://www.youtube.com; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
          )
          .type("text/html")
          .send(
            html.replace(
              'data-profile="local"',
              'data-profile="' + account.id + '"',
            ),
          );
      }
      const fontRoot = studyFonts.get(name);
      if (fontRoot) return file(req, res, fontRoot, name);
      if (name === "stairs.svg") return file(req, res, root, name);
      if (!assets.has(name)) return res.code(404).send();
      const script = await studyScript(db, name);
      if (script !== undefined)
        return res.type("application/javascript").send(script);
      return file(req, res, root, name);
    },
  );
}
