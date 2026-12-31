import { scheduleCleanup } from "./session-cleanup.js";
import { site } from "./config.js";
import { connect } from "./db/connect.js";
import { createApp } from "./app.js";
import { registerAuth } from "./auth.js";
import { serve } from "./host.js";
import { sql } from "drizzle-orm";
const config = site();
if (!process.env.APP_ENV) throw Error("Choose APP_ENV explicitly");
const { pool, db } = await connect(true, config.stage);
const app = createApp(db);
registerAuth(app, db);
serve(app);
scheduleCleanup(app, db);
app.addHook("onClose", async () => pool.end());
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => void app.close());
try {
  await db.execute(sql`select user_id from student_profiles limit 0`);
  console.log(
    await app.listen({
      port: Number(process.env.PORT ?? (config.local ? 5173 : 3000)),
      host: config.local ? "127.0.0.1" : (process.env.HOST ?? "0.0.0.0"),
    }),
  );
} catch {
  await app.close();
  throw Error("Startup failed. Check migrations, host and port.");
}
