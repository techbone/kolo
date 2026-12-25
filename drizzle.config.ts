import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// ENV_FILE=.env.testnet pnpm db:push sets up a hosted database without touching local.db.
config({ path: process.env.ENV_FILE ?? ".env.local" });

const url = process.env.DATABASE_URL ?? "file:local.db";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: url.startsWith("libsql://") ? "turso" : "sqlite",
  dbCredentials: url.startsWith("libsql://")
    ? { url, authToken: process.env.DATABASE_AUTH_TOKEN }
    : { url },
});
