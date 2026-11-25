import { apiAmountToUnits } from "@/lib/ledger/amount";
import { NETWORK_NAME, type AppNetwork, type PaymentDTO } from "./types";

/** What the server expects a payment to be, derived from server-side state, never from the client. */
export type PaymentExpectation = {
  userUid: string;
  amountUnits: number;
  network: AppNetwork;
  /** Metadata keys that must match exactly (e.g. kind, roundId). */
  metadata: Record<string, string>;
};

/**
 * Checks a payment fetched from the Pi API against what we expect before approving it.
 * The client controls createPayment()'s arguments, so the amount, recipient and
 * metadata must be re-checked here. Returns a list of problems; empty = safe to approve.
 */
export function checkPaymentForApproval(p: PaymentDTO, expected: PaymentExpectation): string[] {
  const problems: string[] = [];
  if (p.direction !== "user_to_app") problems.push(`direction is ${p.direction}`);
  if (p.user_uid !== expected.userUid) problems.push("payment belongs to a different user");
  if (p.network !== NETWORK_NAME[expected.network]) problems.push(`network is ${p.network}, expected ${NETWORK_NAME[expected.network]}`);
  if (apiAmountToUnits(p.amount) !== expected.amountUnits) problems.push(`amount ${p.amount} does not match`);
  for (const [key, value] of Object.entries(expected.metadata)) {
    if (String(p.metadata?.[key] ?? "") !== value) problems.push(`metadata.${key} does not match`);
  }
  if (p.status.cancelled || p.status.user_cancelled) problems.push("payment was cancelled");
  if (p.status.developer_completed) problems.push("payment already completed");
  return problems;
}

/** The only condition under which Kolo treats money as having moved. */
export function isSettled(p: PaymentDTO): boolean {
  return (
    p.status.developer_completed &&
    p.status.transaction_verified &&
    !p.status.cancelled &&
    !p.status.user_cancelled &&
    p.transaction !== null
  );
}
