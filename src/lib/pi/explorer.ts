import type { AppNetwork } from "./types";

/** Public Pi Block Explorer link for a transaction. */
export function explorerTxUrl(network: AppNetwork, txid: string): string {
  return `https://blockexplorer.minepi.com/${network}/transactions/${txid}`;
}

export function shortHash(hash: string, head = 6, tail = 6): string {
  return hash.length <= head + tail + 1 ? hash : `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}
