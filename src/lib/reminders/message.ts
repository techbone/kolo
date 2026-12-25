import { unitsToPi } from "@/lib/ledger/amount";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Something a member should know about one round. */
export type Item = {
  kind: "pay" | "collect";
  code: string;
  circle: string;
  amountUnits: number;
  /** Who collects this round. */
  recipient: string;
  opensAt: Date;
  dueAt: Date;
};

/**
 * Worth a message today? When a round opens, on its last day, and for three days after a missed
 * payment. Weekly and monthly circles stay quiet in between, and nobody is chased forever.
 */
export function isTimely({ kind, opensAt, dueAt }: Item, now: Date): boolean {
  const justOpened = now >= opensAt && now.getTime() - opensAt.getTime() < DAY;
  if (kind === "collect") return justOpened;
  const left = dueAt.getTime() - now.getTime();
  return justOpened || (now >= opensAt && left < DAY && left > -3 * DAY);
}

function when(dueAt: Date, now: Date): string {
  const left = dueAt.getTime() - now.getTime();
  if (left < 0) return "It's overdue.";
  const hours = Math.floor(left / HOUR);
  if (hours < 1) return "Due within the hour.";
  if (hours < 48) return `Due in ${hours} ${hours === 1 ? "hour" : "hours"}.`;
  return `Due in ${Math.floor(hours / 24)} days.`;
}

/** At most one message per person per day, about the most urgent thing. */
export function buildReminder(items: Item[], now: Date): { title: string; body: string; subroute: string } | null {
  const timely = items.filter((i) => isTimely(i, now));
  const pay = timely.filter((i) => i.kind === "pay").sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
  if (pay.length > 1) {
    const overdue = pay.filter((i) => i.dueAt < now).length;
    return { title: `${pay.length} payments to make`, body: overdue ? `${overdue} overdue. Open Kolo to see who to pay.` : "Open Kolo to see who to pay.", subroute: "/" };
  }
  if (pay.length === 1) {
    const [p] = pay;
    return { title: `Pay ${unitsToPi(p.amountUnits)} Pi to @${p.recipient}`, body: `${p.circle}. ${when(p.dueAt, now)}`, subroute: `/c/${p.code}` };
  }
  const collect = timely.find((i) => i.kind === "collect");
  if (!collect) return null;
  return { title: "It's your turn to collect", body: `Members of ${collect.circle} are paying you this round.`, subroute: `/c/${collect.code}` };
}
