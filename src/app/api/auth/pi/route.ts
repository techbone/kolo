import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db, schema } from "@/db";
import { issueSessionToken } from "@/lib/auth/session";
import { handler, json } from "@/lib/http";
import { getMe } from "@/lib/pi/platform";

const body = z.object({ accessToken: z.string().min(1) });

/** Exchange a Pi access token for a Kolo session. Identity comes from Pi's /v2/me, never from the client. */
export const POST = handler(async (request) => {
  const { accessToken } = body.parse(await request.json());
  const me = await getMe(accessToken);
  const username = me.username ?? `pioneer-${me.uid.slice(0, 6)}`;

  const [user] = await db()
    .insert(schema.users)
    .values({ id: randomUUID(), piUid: me.uid, username })
    .onConflictDoUpdate({ target: schema.users.piUid, set: { username } })
    .returning();

  const token = await issueSessionToken({ userId: user.id, piUid: user.piUid });
  return json({ token, user: { id: user.id, username: user.username } });
});
