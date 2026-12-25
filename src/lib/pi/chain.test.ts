import { describe, expect, it } from "vitest";
import { piToUnits } from "@/lib/ledger/amount";
import { findTransfer, isPiAddress, type ChainPayment } from "./chain";

const A = "G" + "A".repeat(55), B = "G" + "B".repeat(55), C = "G" + "C".repeat(55);
const pay = (o: Partial<ChainPayment> = {}): ChainPayment => ({
  id: "1", type: "payment", asset_type: "native", from: A, to: B, amount: "5.0000000",
  created_at: "2026-12-28T10:00:00Z", transaction_hash: "h1", transaction_successful: true, ...o,
});
const want = { from: A, to: B, amountUnits: piToUnits("5"), notBefore: new Date("2026-12-28T09:00:00Z") };

describe("findTransfer", () => {
  it("accepts an exact member-to-member transfer", () => {
    expect(findTransfer([pay()], want)?.id).toBe("1");
  });
  it.each([
    ["a different sender", { from: C }],
    ["a different recipient", { to: C }],
    ["one unit short", { amount: "4.9999999" }],
    ["a failed transaction", { transaction_successful: false }],
    ["a payment from before the round opened", { created_at: "2026-12-28T08:59:59Z" }],
    ["a token that is not Pi", { asset_type: "credit_alphanum4" }],
    ["a non-payment operation", { type: "create_account" }],
  ])("rejects %s", (_name, override) => {
    expect(findTransfer([pay(override)], want)).toBeNull();
  });
  it("never counts the same transfer twice", () => {
    expect(findTransfer([pay()], want, new Set(["1"]))).toBeNull();
    expect(findTransfer([pay(), pay({ id: "2" })], want, new Set(["1"]))?.id).toBe("2");
  });
  it("uses the earliest match so an on-time payment is not marked late", () => {
    expect(findTransfer([pay({ id: "2", created_at: "2026-12-29T10:00:00Z" }), pay()], want)?.id).toBe("1");
  });
});

it("validates address shape", () => {
  expect(isPiAddress(A)).toBe(true);
  expect(isPiAddress("GABC")).toBe(false);
});
