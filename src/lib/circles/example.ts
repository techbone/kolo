import { piToUnits } from "@/lib/ledger/amount";
import { paymentStatus, roundWindow, tally } from "@/lib/ledger/circle";
import { buildCircleView } from "./view";

/**
 * The public example. The people and payments are made up, but the schedule, statuses,
 * records and screen come from the same code as a real circle. It has no wallet
 * addresses or transaction links, so nobody can send Pi to it by mistake.
 */
const HOUR = 3_600_000;
const PEOPLE = ["ada", "bayo", "linh", "amara", "chidi"];
const YOU = "amara";

/** `days` moves the clock forward; `yours` lists the rounds you have paid. */
export function exampleCircle(startedAt: Date, days: number, yours: readonly number[]) {
  const now = new Date(startedAt.getTime() + (26 + 24 * days) * HOUR);
  const circle = {
    inviteCode: "EXAMPLE", name: "Market friends", amountUnits: piToUnits("2"), cadence: "daily" as const, size: PEOPLE.length,
    network: "mainnet" as const, status: "active" as const, startsAt: startedAt.toISOString(), organiserId: "chidi",
  };
  const members = PEOPLE.map((id, i) => ({ userId: id, username: id, slot: i + 1, joinedAt: circle.startsAt, wallet: null }));

  const paid: { round: number; payerId: string; paidAt: string; txid: null }[] = [];
  for (let round = 1; round <= PEOPLE.length; round++) {
    const { opensAt, dueAt } = roundWindow(startedAt, circle.cadence, round);
    for (const [i, payerId] of PEOPLE.entries()) {
      if (i + 1 === round) continue;
      // Everyone pays an hour or so in, except Linh, who is a few hours late to round 1.
      const usual = new Date(opensAt.getTime() + (i + 1) * 0.3 * HOUR);
      const at =
        payerId === YOU ? (round === 1 || yours.includes(round) ? usual : null)
        : payerId === "linh" && round === 1 ? new Date(dueAt.getTime() + HOUR)
        : usual;
      if (at && at <= now) paid.push({ round, payerId, paidAt: at.toISOString(), txid: null });
    }
  }

  const records = new Map(PEOPLE.map((id, i) => [id, tally(
    PEOPLE.map((_, r) => r + 1).filter((round) => round !== i + 1).map((round) => {
      const p = paid.find((x) => x.round === round && x.payerId === id);
      return paymentStatus(roundWindow(startedAt, circle.cadence, round), p ? new Date(p.paidAt) : null, now);
    }),
  )]));
  return buildCircleView({ circle, members, paid, records, viewerId: YOU, now });
}
