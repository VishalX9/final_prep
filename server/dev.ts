import { site } from "./config.js";
import { registerPayments } from "./payments/routes.js";
import { sandbox } from "./payments/razorpay.js";
import { readFileSync } from "node:fs";
import { registerAuth } from "./auth.js";
import { connect } from "./db/connect.js";
import { createServer } from "vite";
import { createApp } from "./app.js";

if (!site().local) throw Error("Vite requires development");
const { pool, db } = await connect(true);
const api = createApp(
  db,
  () => {
    try {
      return JSON.parse(readFileSync(".env.dev-access", "utf8"));
    } catch {
      return undefined;
    }
  },
  true,
);
registerAuth(api, db);
if (process.env.RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_SECRET)
  registerPayments(api, db, sandbox());
api.addHook("onClose", async () => {
  await pool.end();
});
const target = await api.listen({ port: 0, host: "127.0.0.1" });
const web = await createServer({
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "^/admin/?(\\?.*)?$": { target, changeOrigin: false },
      "/api": { target, changeOrigin: false },
    },
  },
});
await web.listen();
web.printUrls();
