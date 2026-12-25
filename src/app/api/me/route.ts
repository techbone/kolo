import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { linkWallet } from "@/lib/auth/wallet";
import { handler, json } from "@/lib/http";

const body = z.object({ walletAddress: z.string().trim().optional(), reminders: z.literal(false).optional() });

/** Set a wallet address by hand, or turn reminders off. Turning them on needs Pi's permission, so it goes through sign-in. */
export const POST = handler(async (request) => {
  let user = await requireUser(request);
  const { walletAddress, reminders } = body.parse(await request.json());
  if (walletAddress !== undefined) user = await linkWallet(user, walletAddress);
  if (reminders === false) await db().update(schema.users).set({ reminders }).where(eq(schema.users.id, user.id));
  return json({ wallet: user.walletAddress });
});
