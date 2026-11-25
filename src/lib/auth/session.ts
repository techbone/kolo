import "server-only";
import { sealData, unsealData } from "iron-session";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { env } from "@/lib/env";

/**
 * Sessions are sealed tokens sent in the Authorization header, not cookies.
 * The Pi desktop sandbox embeds the app in an iframe on sandbox.minepi.com, where
 * browsers increasingly block third-party cookies; a header token works in the
 * sandbox, Pi Browser and on PiNet alike. Pi apps re-authenticate on every load,
 * so the token only needs to live in memory.
 */
const TTL_SECONDS = 12 * 60 * 60;

type SessionData = { userId: string; piUid: string };

export function issueSessionToken(data: SessionData): Promise<string> {
  return sealData(data, { password: env().SESSION_PASSWORD, ttl: TTL_SECONDS });
}

export class Unauthorized extends Error {}

/** Resolve the signed-in user from `Authorization: Bearer <token>`, or throw Unauthorized. */
export async function requireUser(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) throw new Unauthorized("Missing session");

  const data = await unsealData<Partial<SessionData>>(token, { password: env().SESSION_PASSWORD, ttl: TTL_SECONDS });
  if (!data.userId) throw new Unauthorized("Session expired");

  const user = await db().query.users.findFirst({ where: eq(schema.users.id, data.userId) });
  if (!user || user.piUid !== data.piUid) throw new Unauthorized("Unknown user");
  return user;
}
