import type { Circle } from "@/db/schema";
import { currentRound, paymentStatus, roundWindow, type Reliability } from "@/lib/ledger/circle";

type Input = {
  circle: Pick<Circle, "inviteCode" | "name" | "amountUnits" | "cadence" | "size" | "network" | "status" | "startsAt" | "organiserId">;
  members: { userId: string; username: string; slot: number | null; joinedAt: string; wallet: string | null }[];
  paid: { round: number; payerId: string; paidAt: string; txid: string | null }[];
  records: Map<string, Reliability>;
  viewerId: string;
  now: Date;
};

/** What one person sees of a circle. Pure, so real circles and the public example share it. */
export function buildCircleView({ circle, members, paid, records, viewerId, now }: Input) {
  const isMember = members.some((m) => m.userId === viewerId);
  const startsAt = circle.startsAt ? new Date(circle.startsAt) : null;

  const rounds = startsAt
    ? Array.from({ length: circle.size }, (_, i) => {
        const number = i + 1;
        const window = roundWindow(startsAt, circle.cadence, number);
        const recipient = members.find((m) => m.slot === number)!;
        return {
          number,
          opensAt: window.opensAt.toISOString(),
          dueAt: window.dueAt.toISOString(),
          recipient: recipient.username,
          mine: recipient.userId === viewerId,
          // Wallet addresses are only ever shown to members of the same circle.
          recipientWallet: isMember ? recipient.wallet : null,
          payments: members
            .filter((m) => m.slot !== number)
            .sort((a, b) => a.slot! - b.slot!)
            .map((m) => {
              const c = paid.find((p) => p.round === number && p.payerId === m.userId);
              return {
                username: m.username,
                me: m.userId === viewerId,
                status: paymentStatus(window, c ? new Date(c.paidAt) : null, now),
                txid: isMember ? (c?.txid ?? null) : null,
              };
            }),
        };
      })
    : [];

  return {
    code: circle.inviteCode,
    name: circle.name,
    amountUnits: circle.amountUnits,
    cadence: circle.cadence,
    size: circle.size,
    network: circle.network,
    status: circle.status === "active" && paid.length === circle.size * (circle.size - 1) ? ("completed" as const) : circle.status,
    currentRound: startsAt ? currentRound(startsAt, circle.cadence, circle.size, now) : null,
    isMember,
    isOrganiser: circle.organiserId === viewerId,
    members: [...members]
      .sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0) || a.joinedAt.localeCompare(b.joinedAt))
      .map((m) => ({
        username: m.username, slot: m.slot, me: m.userId === viewerId,
        organiser: m.userId === circle.organiserId, record: records.get(m.userId)!,
      })),
    rounds,
  };
}
export type CircleView = ReturnType<typeof buildCircleView>;
