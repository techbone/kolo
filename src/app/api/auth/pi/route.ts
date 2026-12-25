import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db, schema } from "@/db";
import { issueSessionToken } from "@/lib/auth/session";
import { linkWallet } from "@/lib/auth/wallet";
import { UserError } from "@/lib/errors";
import { handler, json } from "@/lib/http";
import { getMe } from "@/lib/pi/platform";
import { remindersAvailable } from "@/lib/reminders/service";

const body = z.object({ accessToken: z.string().min(1), walletAddress: z.string().optional(), reminders: z.literal(true).optional() });
const { users } = schema;

/** Exchange a Pi access token for a Kolo session. Identity comes from Pi's /v2/me, never from the client. */
export const POST = handler(async (request) => {
  const input = body.parse(await request.json());
  const me = await getMe(input.accessToken);
  const username = me.username ?? `pioneer-${me.uid.slice(0, 6)}`;

  let [user] = await db()
    .insert(users)
    .values({ id: randomUUID(), piUid: me.uid, username })
    .onConflictDoUpdate({ target: users.piUid, set: { username, ...(input.reminders && { reminders: true }) } })
    .returning();

  // Pi's docs don't list the address on /me, so it may come from the SDK in the browser.
  // A wallet that can't be linked must not block sign-in: the old one stays, or the app asks for one.
  const wallet = me.wallet_address ?? input.walletAddress;
  if (wallet) {
    user = await linkWallet(user, wallet).catch((e) => {
      if (e instanceof UserError) return user;
      throw e;
    });
  }

  const token = await issueSessionToken({ userId: user.id, piUid: user.piUid });
  return json({ token, user: { username: user.username, wallet: user.walletAddress, reminders: remindersAvailable() ? user.reminders : null } });
});
