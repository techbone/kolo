import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Circle, User } from "@/db/schema";
import { env } from "@/lib/env";
import { UserError } from "@/lib/errors";
import {
  assignSlots, currentRound, MIN_SIZE, paymentStatus, roundWindow, tally,
  type Cadence, type PaymentStatus, type Reliability,
} from "@/lib/ledger/circle";
import { fetchPayments, findTransfer } from "@/lib/pi/chain";
import { buildCircleView } from "./view";

const { circles, contributions, memberships, users } = schema;

const newCode = () => randomBytes(5).toString("hex").toUpperCase();

function requireWallet(user: User) {
  if (!user.walletAddress) {
    throw new UserError("Kolo needs your Pi wallet address so members can pay you. Sign in again and allow it.", 422);
  }
}

async function findCircle(code: string): Promise<Circle> {
  const circle = await db().query.circles.findFirst({ where: eq(circles.inviteCode, code.toUpperCase()) });
  if (!circle || circle.network !== env().PI_NETWORK) throw new UserError("No circle with that code", 404);
  return circle;
}

export async function createCircle(
  user: User,
  input: { name: string; amountUnits: number; cadence: Cadence; size: number },
): Promise<string> {
  requireWallet(user);
  const id = randomUUID();
  const inviteCode = newCode();
  await db().batch([
    db().insert(circles).values({ id, inviteCode, organiserId: user.id, network: env().PI_NETWORK, ...input }),
    db().insert(memberships).values({ id: randomUUID(), circleId: id, userId: user.id }),
  ]);
  return inviteCode;
}

export async function joinCircle(user: User, code: string) {
  requireWallet(user);
  const circle = await findCircle(code);
  // Capacity and status are checked inside the insert, so two people can't take the last place.
  const result = await db().run(sql`
    INSERT INTO memberships (id, circle_id, user_id)
    SELECT ${randomUUID()}, c.id, ${user.id} FROM circles c
    WHERE c.id = ${circle.id} AND c.status = 'forming'
      AND (SELECT count(*) FROM memberships m WHERE m.circle_id = c.id) < c.size
    ON CONFLICT (circle_id, user_id) DO NOTHING`);
  if (result.rowsAffected === 0) {
    const already = await db().query.memberships.findFirst({
      where: and(eq(memberships.circleId, circle.id), eq(memberships.userId, user.id)),
    });
    if (!already) throw new UserError("This circle is full or has already started");
  }
}

/** Leave before the start. When the organiser leaves, the circle is cancelled. */
export async function leaveCircle(user: User, code: string) {
  const circle = await findCircle(code);
  // Both deletes only touch a circle that is still forming, so nobody can slip out of a running one.
  const forming = db().select({ id: circles.id }).from(circles).where(and(eq(circles.id, circle.id), eq(circles.status, "forming")));
  if (circle.organiserId === user.id) {
    const [, cancelled] = await db().batch([
      db().delete(memberships).where(inArray(memberships.circleId, forming)),
      db().delete(circles).where(and(eq(circles.id, circle.id), eq(circles.status, "forming"))),
    ]);
    if (cancelled.rowsAffected === 0) throw new UserError("This circle has already started");
    return;
  }
  const left = await db().delete(memberships).where(and(eq(memberships.userId, user.id), inArray(memberships.circleId, forming)));
  if (left.rowsAffected === 0) throw new UserError("You can't leave once the circle has started");
}

/** Start forming the next circle with the same terms. Whoever taps first organises it. */
export async function repeatCircle(user: User, code: string): Promise<string> {
  const view = await getCircle(user, code);
  if (!view.isMember) throw new UserError("You're not in this circle", 403);
  if (!view.ended) throw new UserError("This circle is still running");
  requireWallet(user);
  const previous = await findCircle(code);
  const id = randomUUID();
  await db().transaction(async (tx) => {
    const created = await tx.insert(circles).values({
      id, inviteCode: newCode(), organiserId: user.id, network: previous.network, previousId: previous.id,
      name: previous.name, amountUnits: previous.amountUnits, cadence: previous.cadence, size: previous.size,
    }).onConflictDoNothing().returning({ id: circles.id });
    if (created.length) await tx.insert(memberships).values({ id: randomUUID(), circleId: id, userId: user.id });
  });
  // Someone else may have got there first; either way there is exactly one next circle.
  return (await db().query.circles.findFirst({ where: eq(circles.previousId, previous.id) }))!.inviteCode;
}

export async function startCircle(user: User, code: string) {
  const circle = await findCircle(code);
  if (circle.organiserId !== user.id) throw new UserError("Only the organiser can start the circle", 403);
  await db().transaction(async (tx) => {
    const members = await tx.select().from(memberships).where(eq(memberships.circleId, circle.id));
    if (members.length < MIN_SIZE) throw new UserError(`A circle needs at least ${MIN_SIZE} members`);
    const records = await recordsFor(members.map((m) => m.userId), new Date());
    const started = await tx
      .update(circles)
      .set({ status: "active", size: members.length, startsAt: new Date().toISOString() })
      .where(and(eq(circles.id, circle.id), eq(circles.status, "forming")))
      .returning({ id: circles.id });
    if (started.length === 0) throw new UserError("This circle has already started");
    const ordered = assignSlots(members.map((m) => ({ ...m, record: records.get(m.userId)! })), circle.organiserId);
    for (const [i, m] of ordered.entries()) {
      await tx.update(memberships).set({ slot: i + 1 }).where(eq(memberships.id, m.id));
    }
  });
}

/** The payer's own check of one round. Returns true once their transfer is recorded. */
export async function verifyContribution(user: User, code: string, round: number): Promise<boolean> {
  const circle = await findCircle(code);
  if (circle.status !== "active" || !circle.startsAt) throw new UserError("This circle hasn't started");
  if (round < 1 || round > circle.size) throw new UserError("No such round", 422);

  const members = await loadMembers(circle.id);
  const me = members.find((m) => m.userId === user.id);
  const recipient = members.find((m) => m.slot === round);
  if (!me) throw new UserError("You're not in this circle", 403);
  if (!recipient || recipient.userId === user.id) throw new UserError("This is your round to collect");
  if (!me.wallet || !recipient.wallet) throw new UserError("A wallet address is missing", 422);

  const { opensAt } = roundWindow(new Date(circle.startsAt), circle.cadence, round);
  if (new Date() < opensAt) throw new UserError("This round hasn't opened yet");

  const mine = and(eq(contributions.circleId, circle.id), eq(contributions.round, round), eq(contributions.payerId, user.id));
  if (await db().query.contributions.findFirst({ where: mine })) return true;

  await settleRound(circle, members, round);
  // Always re-read: a simultaneous check may have recorded this transfer first, and
  // telling the payer "not found" then could make them pay twice.
  return Boolean(await db().query.contributions.findFirst({ where: mine }));
}

export type Member = Awaited<ReturnType<typeof loadMembers>>[number];

/** Read the recipient's transfers once and record every unpaid member's payment found among them. */
async function settleRound(circle: Circle, members: Member[], round: number) {
  const recipient = members.find((m) => m.slot === round);
  if (!recipient?.wallet || !circle.startsAt) return;
  const { opensAt } = roundWindow(new Date(circle.startsAt), circle.cadence, round);
  const payments = await fetchPayments(circle.network, recipient.wallet, opensAt);

  const received = await db()
    .select({ op: contributions.chainOpId, circleId: contributions.circleId, round: contributions.round, payerId: contributions.payerId })
    .from(contributions)
    .where(eq(contributions.recipientId, recipient.userId));
  const counted = new Set(received.map((c) => c.op));
  const settled = new Set(received.filter((c) => c.circleId === circle.id && c.round === round).map((c) => c.payerId));

  for (const payer of members) {
    if (!payer.wallet || payer.userId === recipient.userId || settled.has(payer.userId)) continue;
    const transfer = findTransfer(
      payments,
      { from: payer.wallet, to: recipient.wallet, amountUnits: circle.amountUnits, notBefore: opensAt },
      counted,
    );
    if (!transfer) continue;
    // Unique indexes make a simultaneous check harmless.
    await db().insert(contributions).values({
      id: randomUUID(), circleId: circle.id, round, payerId: payer.userId, recipientId: recipient.userId,
      amountUnits: circle.amountUnits, chainOpId: transfer.id, txid: transfer.transaction_hash,
      paidAt: new Date(transfer.created_at).toISOString(),
    }).onConflictDoNothing();
  }
}

/** Rounds checked per sync, newest first. Payers can still check an older round themselves. */
const SYNC_ROUNDS = 5;

/** Look for every member's outstanding payments, so nobody is marked late for forgetting to tap a button. */
export async function syncCircle(user: User, code: string, now = new Date()) {
  const circle = await findCircle(code);
  const members = await loadMembers(circle.id);
  if (!members.some((m) => m.userId === user.id)) throw new UserError("You're not in this circle", 403);
  await settleOpenRounds(circle, members, now);
}

export async function settleOpenRounds(circle: Circle, members: Member[], now: Date) {
  if (circle.status !== "active" || !circle.startsAt) return;
  const paid = await db().select({ round: contributions.round }).from(contributions).where(eq(contributions.circleId, circle.id));
  const open: number[] = [];
  for (let round = currentRound(new Date(circle.startsAt), circle.cadence, circle.size, now); round >= 1; round--) {
    if (paid.filter((p) => p.round === round).length < circle.size - 1) open.push(round);
  }
  await Promise.all(open.slice(0, SYNC_ROUNDS).map((round) => settleRound(circle, members, round)));
}

export function loadMembers(circleId: string) {
  return db()
    .select({
      userId: memberships.userId, slot: memberships.slot, joinedAt: memberships.joinedAt,
      username: users.username, wallet: users.walletAddress,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.circleId, circleId));
}

/** Each user's payment record across every circle they've been in. Derived, never stored. */
export async function recordsFor(userIds: string[], now: Date): Promise<Map<string, Reliability>> {
  const result = new Map<string, Reliability>(userIds.map((id) => [id, { onTime: 0, late: 0, missed: 0 }]));
  if (userIds.length === 0) return result;
  const seats = await db()
    .select({ userId: memberships.userId, slot: memberships.slot, circle: circles })
    .from(memberships)
    .innerJoin(circles, eq(circles.id, memberships.circleId))
    .where(and(inArray(memberships.userId, userIds), eq(circles.status, "active"), eq(circles.network, env().PI_NETWORK)));
  const paid = await db().select().from(contributions).where(inArray(contributions.payerId, userIds));
  const paidAt = new Map(paid.map((p) => [`${p.circleId}:${p.round}:${p.payerId}`, new Date(p.paidAt)]));

  for (const id of userIds) {
    const statuses: PaymentStatus[] = [];
    for (const { slot, circle } of seats.filter((s) => s.userId === id)) {
      for (let round = 1; round <= circle.size; round++) {
        if (round === slot) continue;
        const window = roundWindow(new Date(circle.startsAt!), circle.cadence, round);
        statuses.push(paymentStatus(window, paidAt.get(`${circle.id}:${round}:${id}`) ?? null, now));
      }
    }
    result.set(id, tally(statuses));
  }
  return result;
}

export async function getCircle(user: User, code: string, now = new Date()) {
  const circle = await findCircle(code);
  const members = await loadMembers(circle.id);
  const records = await recordsFor(members.map((m) => m.userId), now);
  const paid = await db().select().from(contributions).where(eq(contributions.circleId, circle.id));
  const next = await db().query.circles.findFirst({ where: eq(circles.previousId, circle.id) });
  return buildCircleView({ circle, members, paid, records, nextCode: next?.inviteCode ?? null, viewerId: user.id, now });
}

export async function listCircles(user: User) {
  const codes = await db()
    .select({ code: circles.inviteCode })
    .from(memberships)
    .innerJoin(circles, eq(circles.id, memberships.circleId))
    .where(and(eq(memberships.userId, user.id), eq(circles.network, env().PI_NETWORK)));
  return Promise.all(
    codes.map(async ({ code }) => {
      const c = await getCircle(user, code);
      const owed = c.rounds.flatMap((r) => r.payments.filter((p) => p.me && (p.status === "due" || p.status === "overdue")));
      return {
        code: c.code, name: c.name, amountUnits: c.amountUnits, cadence: c.cadence, size: c.size, status: c.status, ended: c.ended,
        memberCount: c.members.length, currentRound: c.currentRound,
        owed: owed.length, overdue: owed.some((p) => p.status === "overdue"),
      };
    }),
  );
}
export type CircleSummary = Awaited<ReturnType<typeof listCircles>>[number];
