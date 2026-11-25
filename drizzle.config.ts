import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: ".env.local" });

const url = process.env.DATABASE_URL ?? "file:local.db";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: url.startsWith("libsql://") ? "turso" : "sqlite",
  dbCredentials: url.startsWith("libsql://")
    ? { url, authToken: process.env.DATABASE_AUTH_TOKEN }
    : { url },
});
