import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { loadMembers, settleOpenRounds } from "@/lib/circles/service";
import { env } from "@/lib/env";
import { roundWindow } from "@/lib/ledger/circle";
import { notify, type PiNotification } from "@/lib/pi/platform";
import { buildReminder, type Item } from "./message";

const { circles, contributions, reminderLog, users } = schema;
const DAY = 86_400_000;
const BATCH = 256;

export const remindersAvailable = () => Boolean(env().PI_API_KEY);

/**
 * Once a day: find payments nobody has looked for, then remind people who still owe.
 * Safe to run twice, because Vercel may deliver the same run more than once.
 */
export async function runDaily(now = new Date()) {
  const active = await db().select().from(circles).where(and(eq(circles.status, "active"), eq(circles.network, env().PI_NETWORK)));
  const live = active.filter((c) => now.getTime() - roundWindow(new Date(c.startsAt!), c.cadence, c.size).dueAt.getTime() < 3 * DAY);
  const items = new Map<string, Item[]>();
  let unchecked = 0;

  for (const circle of live) {
    const members = await loadMembers(circle.id);
    try {
      await settleOpenRounds(circle, members, now);
    } catch (e) {
      // Without the blockchain we can't tell who owes, and a wrong reminder could make someone pay twice.
      console.error(`Daily check failed for circle ${circle.id}`, e);
      unchecked++;
      continue;
    }
    const paid = await db().select().from(contributions).where(eq(contributions.circleId, circle.id));
    for (const recipient of members) {
      const window = roundWindow(new Date(circle.startsAt!), circle.cadence, recipient.slot!);
      for (const m of members) {
        const collects = m.userId === recipient.userId;
        if (!collects && paid.some((p) => p.round === recipient.slot && p.payerId === m.userId)) continue;
        const item: Item = {
          kind: collects ? "collect" : "pay", code: circle.inviteCode, circle: circle.name,
          amountUnits: circle.amountUnits, recipient: recipient.username, ...window,
        };
        items.set(m.userId, [...(items.get(m.userId) ?? []), item]);
      }
    }
  }

  const sent = remindersAvailable() ? await send(items, now) : { attempted: 0, delivered: 0 };
  return { circles: live.length, unchecked, ...sent };
}

async function send(items: Map<string, Item[]>, now: Date) {
  const ids = [...items.keys()];
  const optedIn = ids.length ? await db().select().from(users).where(and(inArray(users.id, ids), eq(users.reminders, true))) : [];
  const messages = new Map<string, PiNotification>();
  for (const u of optedIn) {
    const reminder = buildReminder(items.get(u.id)!, now);
    if (reminder) messages.set(u.id, { ...reminder, user_uid: u.piUid });
  }
  if (messages.size === 0) return { attempted: 0, delivered: 0 };

  // Claim today's reminder first, so a second run at the same moment has nothing left to send.
  const day = now.toISOString().slice(0, 10);
  const claimed = await db().insert(reminderLog).values([...messages.keys()].map((userId) => ({ userId, day }))).onConflictDoNothing().returning();
  let delivered = 0;
  for (let i = 0; i < claimed.length; i += BATCH) {
    const batch = claimed.slice(i, i + BATCH);
    try {
      delivered += (await notify(batch.map((c) => messages.get(c.userId)!))).length;
    } catch (e) {
      console.error("Pi did not accept a batch of reminders", e);
      await db().delete(reminderLog).where(and(eq(reminderLog.day, day), inArray(reminderLog.userId, batch.map((c) => c.userId))));
    }
  }
  return { attempted: claimed.length, delivered };
}
