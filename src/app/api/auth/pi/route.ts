import { randomUUID } from "node:crypto";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { issueSessionToken } from "@/lib/auth/session";
import { UserError } from "@/lib/errors";
import { handler, json } from "@/lib/http";
import { isPiAddress } from "@/lib/pi/chain";
import { getMe } from "@/lib/pi/platform";

const body = z.object({ accessToken: z.string().min(1), walletAddress: z.string().optional() });
const { circles, memberships, users } = schema;

/** Exchange a Pi access token for a Kolo session. Identity comes from Pi's /v2/me, never from the client. */
export const POST = handler(async (request) => {
  const input = body.parse(await request.json());
  const me = await getMe(input.accessToken);
  const username = me.username ?? `pioneer-${me.uid.slice(0, 6)}`;

  let [user] = await db()
    .insert(users)
    .values({ id: randomUUID(), piUid: me.uid, username })
    .onConflictDoUpdate({ target: users.piUid, set: { username } })
    .returning();

  // Pi's docs don't list the address on /me, so it may come from the SDK in the browser.
  // It is therefore unique per account and can't change while others are paying it.
  const wallet = me.wallet_address ?? input.walletAddress;
  if (wallet && wallet !== user.walletAddress && isPiAddress(wallet)) {
    const taken = await db().query.users.findFirst({ where: and(eq(users.walletAddress, wallet), ne(users.id, user.id)) });
    if (taken) throw new UserError("That wallet is already linked to another Kolo account");
    const running = user.walletAddress
      ? await db().select({ id: circles.id }).from(memberships).innerJoin(circles, eq(circles.id, memberships.circleId))
          .where(and(eq(memberships.userId, user.id), eq(circles.status, "active"))).limit(1)
      : [];
    if (running.length === 0) {
      [user] = await db().update(users).set({ walletAddress: wallet }).where(eq(users.id, user.id)).returning();
    }
  }

  const token = await issueSessionToken({ userId: user.id, piUid: user.piUid });
  return json({ token, user: { username: user.username, hasWallet: Boolean(user.walletAddress) } });
});
