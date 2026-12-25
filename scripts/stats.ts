/**
 * Real usage, counted from the database. Used for the README, the video and the submission.
 *
 *   ENV_FILE=.env.mainnet pnpm stats
 *
 * Totals only: no usernames or wallet addresses.
 */
import { createClient } from "@libsql/client";
import { config } from "dotenv";
import { unitsToPi } from "../src/lib/ledger/amount";

config({ path: process.env.ENV_FILE ?? ".env.local" });

async function main() {
  const url = process.env.DATABASE_URL ?? "file:local.db";
  const db = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
  const one = async (sql: string) => Number((await db.execute(sql)).rows[0][0] ?? 0);
  const rows: [string, string | number][] = [
    ["People signed in", await one("select count(*) from users")],
    ["People in a started circle", await one("select count(distinct m.user_id) from memberships m join circles c on c.id = m.circle_id where c.status = 'active'")],
    ["People in 2 or more started circles", await one("select count(*) from (select m.user_id from memberships m join circles c on c.id = m.circle_id where c.status = 'active' group by m.user_id having count(*) > 1)")],
    ["Circles started", await one("select count(*) from circles where status = 'active'")],
    ["Circles repeated", await one("select count(*) from circles where status = 'active' and previous_id is not null")],
    ["Verified payments", await one("select count(*) from contributions")],
    ["People who paid on 2 or more days", await one("select count(*) from (select payer_id from contributions group by payer_id having count(distinct substr(paid_at, 1, 10)) > 1)")],
    ["Pi paid between members", unitsToPi(await one("select sum(amount_units) from contributions"))],
  ];
  console.log(`Kolo usage, ${new Date().toISOString()}, ${url.startsWith("file:") ? "local database" : "hosted database"}, PI_NETWORK=${process.env.PI_NETWORK ?? "testnet"}`);
  for (const [label, value] of rows) console.log(`${label.padEnd(38)}${value}`);
}
void main();
