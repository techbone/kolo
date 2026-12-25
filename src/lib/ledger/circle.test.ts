import { describe, expect, it } from "vitest";
import { addPeriods, assignSlots, currentRound, paymentStatus, roundWindow, tally } from "./circle";

const start = new Date("2026-12-28T09:00:00Z");

describe("schedule", () => {
  it("opens round 1 at the start and closes it one period later", () => {
    const w = roundWindow(start, "weekly", 1);
    expect(w.opensAt.toISOString()).toBe("2026-12-28T09:00:00.000Z");
    expect(w.dueAt.toISOString()).toBe("2027-01-04T09:00:00.000Z");
  });

  it("clamps monthly rounds to the end of short months without drifting", () => {
    const jan31 = new Date("2027-01-31T09:00:00Z");
    expect(addPeriods(jan31, "monthly", 1).toISOString()).toBe("2027-02-28T09:00:00.000Z");
    expect(addPeriods(jan31, "monthly", 2).toISOString()).toBe("2027-03-31T09:00:00.000Z");
  });

  it("moves to the next round at the due time and never past the last", () => {
    expect(currentRound(start, "daily", 3, start)).toBe(1);
    expect(currentRound(start, "daily", 3, addPeriods(start, "daily", 1))).toBe(2);
    expect(currentRound(start, "daily", 3, addPeriods(start, "daily", 99))).toBe(3);
  });
});

describe("paymentStatus", () => {
  const w = roundWindow(start, "daily", 1);
  const after = new Date(w.dueAt.getTime() + 1);
  it("separates on time, late, due, overdue and upcoming", () => {
    expect(paymentStatus(w, w.dueAt, after)).toBe("paid");
    expect(paymentStatus(w, after, after)).toBe("paid_late");
    expect(paymentStatus(w, null, w.opensAt)).toBe("due");
    expect(paymentStatus(w, null, after)).toBe("overdue");
    expect(paymentStatus(w, null, new Date(w.opensAt.getTime() - 1))).toBe("upcoming");
  });
  it("counts only settled facts in the record", () => {
    expect(tally(["paid", "paid", "paid_late", "overdue", "due", "upcoming"])).toEqual({ onTime: 2, late: 1, missed: 1 });
  });
});

describe("assignSlots", () => {
  const m = (userId: string, joinedAt: string, onTime = 0, late = 0, missed = 0) => ({
    userId, joinedAt, record: { onTime, late, missed },
  });
  it("puts proven payers first and anyone who missed a payment last", () => {
    const order = assignSlots([m("defaulter", "1", 50, 0, 1), m("new", "2"), m("proven", "3", 5)], "none");
    expect(order.map((x) => x.userId)).toEqual(["proven", "new", "defaulter"]);
  });
  it("makes the organiser collect last among equals", () => {
    expect(assignSlots([m("org", "1"), m("b", "2"), m("c", "3")], "org").map((x) => x.userId)).toEqual(["b", "c", "org"]);
  });
});
