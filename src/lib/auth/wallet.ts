import "server-only";
import { and, eq, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import type { User } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { roundWindow } from "@/lib/ledger/circle";
import { isPiAddress } from "@/lib/pi/chain";

const { circles, memberships, users } = schema;

/**
 * Save the address members will pay. It comes from the Pi SDK or is typed by its owner, so
 * neither proves ownership: it is unique per account and can't change while others are paying it.
 */
export async function linkWallet(user: User, address: string): Promise<User> {
  if (address === user.walletAddress) return user;
  if (!isPiAddress(address)) throw new UserError("That isn't a Pi wallet address. Copy it from Pi Wallet; it starts with G.", 422);

  const taken = await db().query.users.findFirst({ where: and(eq(users.walletAddress, address), ne(users.id, user.id)) });
  if (taken) throw new UserError("That wallet is already linked to another Kolo account");
  if (user.walletAddress) {
    const started = await db().select({ startsAt: circles.startsAt, cadence: circles.cadence, size: circles.size }).from(memberships).innerJoin(circles, eq(circles.id, memberships.circleId))
      .where(and(eq(memberships.userId, user.id), eq(circles.status, "active")));
    const now = new Date();
    if (started.some((c) => roundWindow(new Date(c.startsAt!), c.cadence, c.size).dueAt > now)) throw new UserError("You can't change your wallet while a circle is running");
  }
  const [updated] = await db().update(users).set({ walletAddress: address }).where(eq(users.id, user.id)).returning();
  return updated;
}
