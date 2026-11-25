import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { User } from "@/db/schema";
import { env } from "@/lib/env";
import { apiAmountToUnits, piToUnits } from "@/lib/ledger/amount";
import { approvePayment, cancelPayment, completePayment, getPayment, PiApiError } from "@/lib/pi/platform";
import type { PaymentDTO } from "@/lib/pi/types";
import { checkPaymentForApproval, isSettled } from "@/lib/pi/verify";

/** M1 rails check: a fixed 0.01 Pi payment to prove sign-in → pay → verify end to end. */
export const TEST_PAYMENT = { amountUnits: piToUnits("0.01"), memo: "Kolo rails check", metadata: { kind: "test" } } as const;

export class PaymentRejected extends Error {
  constructor(public readonly problems: string[]) {
    super(`Payment rejected: ${problems.join("; ")}`);
  }
}

export type PaymentView = {
  id: string;
  status: "approved" | "completed" | "cancelled" | "failed";
  amountUnits: number;
  txid: string | null;
  network: "testnet" | "mainnet";
};

const view = (p: PaymentDTO, status: PaymentView["status"]): PaymentView => ({
  id: p.identifier,
  status,
  amountUnits: apiAmountToUnits(p.amount),
  txid: p.transaction?.txid ?? null,
  network: env().PI_NETWORK,
});

/** Step 1 (server): check the payment matches what we asked for, record it, approve it. */
export async function approveTestPayment(user: User, paymentId: string): Promise<PaymentView> {
  const payment = await getPayment(paymentId);
  const problems = checkPaymentForApproval(payment, {
    userUid: user.piUid,
    amountUnits: TEST_PAYMENT.amountUnits,
    network: env().PI_NETWORK,
    metadata: { kind: TEST_PAYMENT.metadata.kind },
  });
  if (problems.length) throw new PaymentRejected(problems);

  await db()
    .insert(schema.payments)
    .values({
      id: payment.identifier,
      kind: "test",
      direction: "u2a",
      network: env().PI_NETWORK,
      userId: user.id,
      amountUnits: apiAmountToUnits(payment.amount),
      status: "approved",
      rawJson: JSON.stringify(payment),
    })
    .onConflictDoNothing();

  if (!payment.status.developer_approved) await approvePayment(paymentId);
  return view(payment, "approved");
}

/**
 * Step 3 (server): tell Pi we saw the txid, then re-fetch and only mark the payment
 * completed once Pi reports it completed AND chain-verified.
 */
export async function completeUserPayment(user: User, paymentId: string, txid: string): Promise<PaymentView> {
  const before = await getPayment(paymentId);
  if (before.user_uid !== user.piUid) throw new PaymentRejected(["payment belongs to a different user"]);
  if (before.transaction && before.transaction.txid !== txid) throw new PaymentRejected(["txid does not match"]);

  if (!before.status.developer_completed) {
    try {
      await completePayment(paymentId, txid);
    } catch (error) {
      // A retry after a dropped response may hit an already-completed payment; the re-fetch below decides.
      if (!(error instanceof PiApiError && error.status < 500)) throw error;
    }
  }

  const after = await getPayment(paymentId);
  const settled = isSettled(after);
  await db()
    .update(schema.payments)
    .set({
      status: settled ? "completed" : "approved",
      txid: after.transaction?.txid ?? null,
      rawJson: JSON.stringify(after),
      updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`,
    })
    .where(and(eq(schema.payments.id, paymentId), eq(schema.payments.userId, user.id)));

  return view(after, settled ? "completed" : "approved");
}

/**
 * Pi blocks a user from starting a new payment while one is incomplete.
 * If it reached the chain, complete it; if it never did, cancel it.
 */
export async function resolveIncompletePayment(user: User, paymentId: string): Promise<PaymentView> {
  const payment = await getPayment(paymentId);
  if (payment.user_uid !== user.piUid) throw new PaymentRejected(["payment belongs to a different user"]);

  if (payment.transaction) {
    await db()
      .insert(schema.payments)
      .values({
        id: payment.identifier,
        kind: payment.metadata?.kind === "contribution" ? "contribution" : "test",
        direction: "u2a",
        network: env().PI_NETWORK,
        userId: user.id,
        amountUnits: apiAmountToUnits(payment.amount),
        status: "approved",
        rawJson: JSON.stringify(payment),
      })
      .onConflictDoNothing();
    return completeUserPayment(user, paymentId, payment.transaction.txid);
  }

  if (!payment.status.cancelled && !payment.status.user_cancelled) await cancelPayment(paymentId);
  await db()
    .update(schema.payments)
    .set({ status: "cancelled", updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))` })
    .where(eq(schema.payments.id, paymentId));
  return view(payment, "cancelled");
}
