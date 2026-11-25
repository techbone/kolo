/**
 * Headless rails check against the real Pi Platform API (no browser needed):
 *  1. the server API key is accepted, and which network it belongs to
 *  2. every payment Kolo recorded as completed is re-verified against Pi
 * Output is saved to docs/evidence/ so judges can see it.
 *
 *   pnpm check:pi
 */
import { config } from "dotenv";
import { mkdirSync, writeFileSync } from "node:fs";
import { createClient } from "@libsql/client";

config({ path: ".env.local" });

const key = process.env.PI_API_KEY;
const network = process.env.PI_NETWORK ?? "testnet";
if (!key) {
  console.error("PI_API_KEY is not set in .env.local");
  process.exit(1);
}

const lines: string[] = [];
const log = (s: string) => (console.log(s), lines.push(s));

async function pi(path: string) {
  const res = await fetch(`https://api.minepi.com/v2${path}`, { headers: { Authorization: `Key ${key}` } });
  return { status: res.status, body: await res.json().catch(() => null) };
}

log(`# Kolo rails check — ${new Date().toISOString()} — PI_NETWORK=${network}`);

const probe = await pi("/payments/incomplete_server_payments");
log(`API key: ${probe.status === 200 ? "accepted" : `REJECTED (${probe.status})`}`);
if (probe.status === 200) log(`Open A2U payments: ${probe.body?.incomplete_server_payments?.length ?? 0}`);

const db = createClient({ url: process.env.DATABASE_URL ?? "file:local.db", authToken: process.env.DATABASE_AUTH_TOKEN });
const { rows } = await db.execute("select id, txid, amount_units from payments where status = 'completed'");
log(`Completed payments in Kolo DB: ${rows.length}`);

let ok = 0;
for (const row of rows) {
  const { status, body } = await pi(`/payments/${row.id}`);
  const verified = status === 200 && body?.status?.transaction_verified && body?.status?.developer_completed;
  const sameTx = body?.transaction?.txid === row.txid;
  if (verified && sameTx) ok++;
  log(`- ${row.id} tx ${row.txid} → ${verified && sameTx ? "verified by Pi" : `MISMATCH (http ${status})`} [${body?.network}]`);
}
log(`Re-verified ${ok}/${rows.length} payments against the Pi Platform API.`);

mkdirSync("docs/evidence", { recursive: true });
writeFileSync(`docs/evidence/rails-check-${network}.txt`, lines.join("\n") + "\n");
process.exit(probe.status === 200 && ok === rows.length ? 0 : 1);
