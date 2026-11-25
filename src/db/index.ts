import "server-only";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { env } from "@/lib/env";
import * as schema from "./schema";

let instance: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function db() {
  if (!instance) {
    const { DATABASE_URL, DATABASE_AUTH_TOKEN } = env();
    instance = drizzle(createClient({ url: DATABASE_URL, authToken: DATABASE_AUTH_TOKEN }), { schema });
  }
  return instance;
}

export { schema };
