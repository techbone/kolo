/** Pure savings-circle rules. No I/O, so every rule here is unit-tested. */

export const CADENCES = ["daily", "weekly", "monthly"] as const;
export type Cadence = (typeof CADENCES)[number];
export const MIN_SIZE = 2;
export const MAX_SIZE = 30;

/** Start of the round after `n` periods. Months clamp to the last day (Jan 31 → Feb 28). */
export function addPeriods(start: Date, cadence: Cadence, n: number): Date {
  const d = new Date(start);
  if (cadence === "daily") d.setUTCDate(d.getUTCDate() + n);
  else if (cadence === "weekly") d.setUTCDate(d.getUTCDate() + 7 * n);
  else {
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + n);
    const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, lastDay));
  }
  return d;
}

/** Rounds are 1-based; round n is collected by the member in slot n. */
export function roundWindow(startsAt: Date, cadence: Cadence, round: number) {
  return { opensAt: addPeriods(startsAt, cadence, round - 1), dueAt: addPeriods(startsAt, cadence, round) };
}

/** The round open at `now`, clamped to 1..size. */
export function currentRound(startsAt: Date, cadence: Cadence, size: number, now: Date): number {
  let round = 1;
  while (round < size && now >= roundWindow(startsAt, cadence, round).dueAt) round++;
  return round;
}

export type Reliability = { onTime: number; late: number; missed: number };

export type PaymentStatus = "paid" | "paid_late" | "due" | "overdue" | "upcoming";

export function paymentStatus(
  window: { opensAt: Date; dueAt: Date },
  paidAt: Date | null,
  now: Date,
): PaymentStatus {
  if (paidAt) return paidAt <= window.dueAt ? "paid" : "paid_late";
  if (now < window.opensAt) return "upcoming";
  return now <= window.dueAt ? "due" : "overdue";
}

export function tally(statuses: PaymentStatus[]): Reliability {
  return {
    onTime: statuses.filter((s) => s === "paid").length,
    late: statuses.filter((s) => s === "paid_late").length,
    missed: statuses.filter((s) => s === "overdue").length,
  };
}

/**
 * Turn order. Collecting early is the risky position (you can stop paying after),
 * so it is earned: fewest missed, then fewest late, then most on-time payments.
 * On a tie the organiser goes last, then whoever joined first goes first.
 */
export function assignSlots<T extends { userId: string; joinedAt: string; record: Reliability }>(
  members: T[],
  organiserId: string,
): T[] {
  return [...members].sort(
    (a, b) =>
      a.record.missed - b.record.missed ||
      a.record.late - b.record.late ||
      b.record.onTime - a.record.onTime ||
      Number(a.userId === organiserId) - Number(b.userId === organiserId) ||
      a.joinedAt.localeCompare(b.joinedAt) ||
      a.userId.localeCompare(b.userId),
  );
}
