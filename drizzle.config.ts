import { defineConfig } from "drizzle-kit";
// Generation only. Database operations use the guarded development runner.
export default defineConfig({
  dialect: "postgresql",
  schema: "./server/db/schema.ts",
  out: "./drizzle",
});
