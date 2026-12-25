import "server-only";
import { z } from "zod";

const schema = z.object({
  /** Only needed for Pi SDK payments (/check). Sign-in and circles work without it. */
  PI_API_KEY: z.string().optional(),
  PI_NETWORK: z.enum(["testnet", "mainnet"]).default("testnet"),
  PI_WALLET_SEED: z.string().optional(),
  PI_VALIDATION_KEY: z.string().optional(),
  SESSION_PASSWORD: z.string().min(32, "SESSION_PASSWORD must be at least 32 characters"),
  DATABASE_URL: z.string().default("file:local.db"),
  DATABASE_AUTH_TOKEN: z.string().optional(),
});

let cached: z.infer<typeof schema> | null = null;

/** Validated server env. Throws a readable error naming the missing variable. */
export function env() {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      throw new Error(`Invalid environment: ${parsed.error.issues.map((i) => i.message).join("; ")}`);
    }
    cached = parsed.data;
  }
  return cached;
}
