import { piToUnits } from "@/lib/ledger/amount";
import type { AppNetwork } from "./types";

/**
 * Reads the public Pi blockchain. No API key and no app wallet: Kolo never holds
 * funds, it only checks that one member paid another.
 */
const HORIZON: Record<AppNetwork, string> = {
  testnet: "https://api.testnet.minepi.com",
  mainnet: "https://api.mainnet.minepi.com",
};

export type ChainPayment = {
  id: string;
  type: string;
  asset_type?: string;
  from?: string;
  to?: string;
  amount?: string;
  created_at: string;
  transaction_hash: string;
  transaction_successful: boolean;
};

export type ExpectedTransfer = { from: string; to: string; amountUnits: number; notBefore: Date };

/** Shape and checksum (CRC16-XModem over the decoded key), so a corrupted address is never shown to payers. */
export function isPiAddress(s: string): boolean {
  if (!/^G[A-Z2-7]{55}$/.test(s)) return false;
  const bytes: number[] = [];
  let buffer = 0, bits = 0;
  for (const c of s) {
    buffer = ((buffer << 5) | "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c)) & 0xfff;
    bits += 5;
    if (bits >= 8) bytes.push((buffer >> (bits -= 8)) & 0xff);
  }
  let crc = 0;
  for (const byte of bytes.slice(0, 33)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return bytes[33] === (crc & 0xff) && bytes[34] === crc >> 8;
}

/** The oldest transfer that satisfies the expectation exactly and has not been counted already. */
export function findTransfer(
  payments: ChainPayment[],
  want: ExpectedTransfer,
  alreadyCounted: ReadonlySet<string> = new Set(),
): ChainPayment | null {
  const matches = payments.filter(
    (p) =>
      p.type === "payment" &&
      p.asset_type === "native" &&
      p.transaction_successful &&
      p.from === want.from &&
      p.to === want.to &&
      p.amount !== undefined &&
      piToUnits(p.amount) === want.amountUnits &&
      new Date(p.created_at) >= want.notBefore &&
      !alreadyCounted.has(p.id),
  );
  return matches.sort((a, b) => a.created_at.localeCompare(b.created_at))[0] ?? null;
}

export class ChainUnavailable extends Error {}

/** An account's payments, newest first, back to `notBefore`. */
export async function fetchPayments(network: AppNetwork, account: string, notBefore: Date): Promise<ChainPayment[]> {
  const found: ChainPayment[] = [];
  let cursor = "";
  for (let page = 0; page < 10; page++) {
    const url = `${HORIZON[network]}/accounts/${account}/payments?order=desc&limit=200${cursor && `&cursor=${cursor}`}`;
    let res: Response;
    try {
      res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
    } catch {
      throw new ChainUnavailable("Could not reach the Pi blockchain");
    }
    if (res.status === 404) return found; // wallet not active on this network yet
    if (!res.ok) throw new ChainUnavailable(`Pi blockchain returned ${res.status}`);
    const records: (ChainPayment & { paging_token: string })[] = (await res.json())._embedded.records;
    found.push(...records);
    const last = records.at(-1);
    if (records.length < 200 || !last || new Date(last.created_at) < notBefore) break;
    cursor = last.paging_token;
  }
  return found;
}
