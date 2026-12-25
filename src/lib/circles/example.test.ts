import { describe, expect, it } from "vitest";
import { exampleCircle } from "./example";

const start = new Date("2026-12-28T09:00:00Z");
const you = (c: ReturnType<typeof exampleCircle>) => c.members.find((m) => m.me)!.record;
const owed = (c: ReturnType<typeof exampleCircle>) =>
  c.rounds.filter((r) => r.payments.some((p) => p.me && (p.status === "due" || p.status === "overdue"))).map((r) => r.number);

describe("example circle", () => {
  it("opens on round 2 with your payment due and one member paid late", () => {
    const c = exampleCircle(start, 0, []);
    expect(c.currentRound).toBe(2);
    expect(owed(c)).toEqual([2]);
    expect(c.members.find((m) => m.username === "linh")!.record.late).toBe(1);
  });
  it("clears the payment and adds to your record once you pay", () => {
    const c = exampleCircle(start, 0, [2]);
    expect(owed(c)).toEqual([]);
    expect(you(c)).toEqual({ onTime: 2, late: 0, missed: 0 });
  });
  it("marks you as missed if the day passes first", () => {
    const c = exampleCircle(start, 1, []);
    expect(owed(c)).toEqual([2, 3]);
    expect(you(c).missed).toBe(1);
  });
  it("lets you collect on round 4 and finishes when everyone has paid", () => {
    expect(exampleCircle(start, 2, [2, 3]).rounds[3].mine).toBe(true);
    expect(exampleCircle(start, 3, [2, 3, 5]).status).toBe("completed");
  });
  it("never contains an address or a transaction link", () => {
    const c = exampleCircle(start, 3, [2, 3, 5]);
    expect(c.rounds.every((r) => r.recipientWallet === null && r.payments.every((p) => p.txid === null))).toBe(true);
  });
});
