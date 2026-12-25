import { describe, expect, it } from "vitest";
import { buildReminder, isTimely, type Item } from "./message";

const at = (s: string) => new Date(`2026-12-${s}Z`);
const pay: Item = { kind: "pay", code: "ABC", circle: "Market friends", amountUnits: 20_000_000, recipient: "ada", opensAt: at("20T09:00:00"), dueAt: at("27T09:00:00") };

describe("reminders", () => {
  it("speaks up when a round opens, on its last day, and for three days after", () => {
    expect(isTimely(pay, at("20T10:00:00"))).toBe(true);
    expect(isTimely(pay, at("23T10:00:00"))).toBe(false);
    expect(isTimely(pay, at("26T10:00:00"))).toBe(true);
    expect(isTimely(pay, at("29T10:00:00"))).toBe(true);
    expect(isTimely(pay, at("30T10:00:00"))).toBe(false);
  });
  it("says nothing before a round opens", () => {
    expect(buildReminder([pay], at("19T10:00:00"))).toBeNull();
    const daily = { ...pay, dueAt: at("21T09:00:00") };
    expect(buildReminder([daily], at("20T08:00:00"))).toBeNull();
  });
  it("names the amount, the person and the time left, and opens the circle", () => {
    expect(buildReminder([pay], at("26T19:00:00"))).toEqual({
      title: "Pay 2 Pi to @ada", body: "Market friends. Due in 14 hours.", subroute: "/c/ABC",
    });
    expect(buildReminder([pay], at("27T10:00:00"))!.body).toBe("Market friends. It's overdue.");
  });
  it("sends one message for several payments", () => {
    expect(buildReminder([pay, { ...pay, code: "DEF" }], at("27T10:00:00"))).toEqual({
      title: "2 payments to make", body: "2 overdue. Open Kolo to see who to pay.", subroute: "/",
    });
  });
  it("mentions collecting only when there is nothing to pay", () => {
    const collect: Item = { ...pay, kind: "collect" };
    expect(buildReminder([collect], at("20T10:00:00"))!.title).toBe("It's your turn to collect");
    expect(buildReminder([collect, pay], at("20T10:00:00"))!.title).toBe("Pay 2 Pi to @ada");
    expect(buildReminder([collect], at("22T10:00:00"))).toBeNull();
  });
});
