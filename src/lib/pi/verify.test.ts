import { describe, expect, it } from "vitest";
import { piToUnits } from "@/lib/ledger/amount";
import type { PaymentDTO } from "./types";
import { checkPaymentForApproval, isSettled, type PaymentExpectation } from "./verify";

function payment(overrides: Partial<PaymentDTO> = {}): PaymentDTO {
  return {
    identifier: "pay_1",
    user_uid: "uid_alice",
    amount: 0.01,
    memo: "Kolo test contribution",
    metadata: { kind: "test" },
    from_address: "GALICE",
    to_address: "GKOLO",
    direction: "user_to_app",
    created_at: "2026-11-25T10:00:00Z",
    network: "Pi Testnet",
    status: {
      developer_approved: false,
      transaction_verified: false,
      developer_completed: false,
      cancelled: false,
      user_cancelled: false,
    },
    transaction: null,
    ...overrides,
  };
}

const expected: PaymentExpectation = {
  userUid: "uid_alice",
  amountUnits: piToUnits("0.01"),
  network: "testnet",
  metadata: { kind: "test" },
};

describe("checkPaymentForApproval", () => {
  it("accepts a payment that matches the server-side intent", () => {
    expect(checkPaymentForApproval(payment(), expected)).toEqual([]);
  });

  it("rejects a tampered amount (client edited createPayment args)", () => {
    expect(checkPaymentForApproval(payment({ amount: 0.001 }), expected)).toContain("amount 0.001 does not match");
  });

  it("rejects someone else's payment", () => {
    expect(checkPaymentForApproval(payment({ user_uid: "uid_mallory" }), expected)).toContain(
      "payment belongs to a different user",
    );
  });

  it("rejects a Mainnet payment on a Testnet app and vice versa", () => {
    expect(checkPaymentForApproval(payment({ network: "Pi Network" }), expected)[0]).toMatch(/network/);
  });

  it("rejects mismatched metadata", () => {
    expect(checkPaymentForApproval(payment({ metadata: { kind: "contribution" } }), expected)).toContain(
      "metadata.kind does not match",
    );
  });

  it("rejects A2U and cancelled payments", () => {
    expect(checkPaymentForApproval(payment({ direction: "app_to_user" }), expected)).toContain("direction is app_to_user");
    const cancelled = payment({ status: { ...payment().status, user_cancelled: true } });
    expect(checkPaymentForApproval(cancelled, expected)).toContain("payment was cancelled");
  });
});

describe("isSettled", () => {
  const done = payment({
    status: {
      developer_approved: true,
      transaction_verified: true,
      developer_completed: true,
      cancelled: false,
      user_cancelled: false,
    },
    transaction: { txid: "abc", verified: true, _link: "https://api.testnet.minepi.com/transactions/abc" },
  });

  it("is true only when completed, verified, and a transaction exists", () => {
    expect(isSettled(done)).toBe(true);
  });

  it("is false when approved but not yet completed (never credit on approval)", () => {
    expect(isSettled(payment({ status: { ...done.status, developer_completed: false } }))).toBe(false);
  });

  it("is false when the chain has not verified the transaction", () => {
    expect(isSettled({ ...done, status: { ...done.status, transaction_verified: false } })).toBe(false);
  });
});
