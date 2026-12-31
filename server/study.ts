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
const fontFile = "dm-sans-latin-wght-normal.woff2";
const html = readFileSync(root + "/index.html", "utf8").replace(
  "<body ",
  `<style>
    @font-face{font-family:"DM Sans";font-weight:100 1000;font-display:swap;src:url("${fontFile}")}
    body, body * {
      font-family:"DM Sans",sans-serif !important;
      font-variant-numeric:tabular-nums !important;
    }
    body h1, body h2, body .brand {font-weight:600}
    html:root[data-theme=dark] {
      --panel:#211e21;--ink:#faf7f9;--soft:#c8bec5;--edge:#3c353b;--shade:#2b262a;--accent:#f198bc;
      background:#171517;
    }
    html[data-theme=dark] body {--r:#f198bc;background:#171517!important}
    html[data-theme=dark] .pie {background:conic-gradient(#ed87ae var(--fill),#3c353b 0)}
    html[data-theme] :focus-visible {outline-color:var(--r)}
    html[data-theme=light] body {
      --r:#a3346a;
      --l:#e5e5e5;
      background:#fff;
      color:#2b2330;
    }
    html[data-theme=light] body :is(.primary,.current) {
      background:#a3346a;
      color:#fff;
    }
    html[data-theme=light] body :is(.primary,.current) :is(span,svg,small,b) {color:inherit}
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
            "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; frame-src 'none'; media-src 'none'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
          )
          .type("text/html")
          .send(
            html.replace(
              'data-profile="local"',
              'data-profile="' + account.id + '"',
            ),
          );
      }
      if (name === fontFile)
        return file(
          req,
          res,
          "node_modules/@fontsource-variable/dm-sans/files",
          name,
        );
      if (name === "stairs.svg") return file(req, res, root, name);
      if (!assets.has(name)) return res.code(404).send();
      const script = await studyScript(db, name);
      if (script !== undefined)
        return res.type("application/javascript").send(script);
      return file(req, res, root, name);
    },
  );
}
