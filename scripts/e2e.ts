/**
 * End-to-end check of the circle flow: the built app, its real HTTP API, a throwaway
 * database, and the live Pi Testnet blockchain.
 *
 *   pnpm build && pnpm e2e
 *
 * Simplified: users are inserted directly (a real Pi sign-in needs a person in Pi Browser),
 * and the transfer it verifies is a recent public Testnet transfer between two strangers,
 * with the circle's start time moved to just before it.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { sealData } from "iron-session";

const PORT = 3111;
const BASE = `http://localhost:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), "kolo-e2e-"));
const password = "e2e-only-password-e2e-only-password";
const cronSecret = "e2e-only-cron-secret";
const env = { ...process.env, DATABASE_URL: `file:${dir}/e2e.db`, SESSION_PASSWORD: password, PI_NETWORK: "testnet", PI_API_KEY: "", CRON_SECRET: cronSecret };

const lines: string[] = [];
let failed = 0;
const log = (s: string) => (console.log(s), lines.push(s));
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  log(`${ok ? "PASS" : "FAIL"}  ${name}${detail && `  (${detail})`}`);
};

type Transfer = { type: string; asset_type: string; from: string; to: string; amount: string; created_at: string; transaction_hash: string; transaction_successful: boolean };

/** A recent transfer to verify, plus unrelated real addresses for the other members. */
async function recentTransfer(): Promise<{ transfer: Transfer; others: string[] }> {
  const records: Transfer[] = [];
  let url = "https://api.testnet.minepi.com/payments?order=desc&limit=200";
  // Testnet has quiet spells when a page is mostly one busy account, so look further back.
  for (let page = 0; page < 15; page++) {
    const body = await (await fetch(url, { signal: AbortSignal.timeout(15_000) })).json();
    records.push(...body._embedded.records);
    const usable = records.find((p) => p.type === "payment" && p.asset_type === "native" && p.transaction_successful && p.from !== p.to && Number(p.amount) >= 0.01);
    const others = [...new Set(records.flatMap((p) => [p.from, p.to]))].filter((a) => a && a !== usable?.from && a !== usable?.to).slice(0, 5);
    if (usable && others.length === 5) return { transfer: usable, others };
    url = body._links.next.href;
  }
  throw new Error("Not enough Testnet activity in the last 3,000 payments; run again later");
}

async function main() {
  const push = spawnSync("pnpm", ["exec", "drizzle-kit", "push"], { env, encoding: "utf8" });
  if (push.status !== 0) throw new Error(push.stderr || push.stdout);
  const db = createClient({ url: env.DATABASE_URL });
  const { transfer, others } = await recentTransfer();
  const spare = others[4];

  const wallets: Record<string, string> = {
    organiser: others[0], collector: transfer.to, payer: transfer.from, extra1: others[1], extra2: others[2], outsider: others[3],
  };
  const tokens: Record<string, string> = {};
  for (const [name, wallet] of Object.entries(wallets)) {
    await db.execute({ sql: "insert into users (id, pi_uid, username, wallet_address) values (?,?,?,?)", args: [name, `uid-${name}`, name, wallet] });
    tokens[name] = await sealData({ userId: name, piUid: `uid-${name}` }, { password });
  }
  const call = async (who: string | null, path: string, body?: unknown) => {
    const res = await fetch(BASE + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", ...(who ? { Authorization: `Bearer ${tokens[who]}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  };

  log(`Kolo end-to-end, ${new Date().toISOString()}, live Pi Testnet chain`);
  check("API refuses requests with no session", (await call(null, "/api/circles")).status === 401);
  check("rejects a zero amount", (await call("organiser", "/api/circles", { name: "Bad", amount: "0", cadence: "daily", size: 3 })).status === 400);

  const created = await call("organiser", "/api/circles", { name: "E2E circle", amount: transfer.amount, cadence: "daily", size: 4 });
  const path = `/api/circles/${created.data.code}`;
  check("creates a circle", created.status === 201);
  check("can't start alone", (await call("organiser", `${path}/start`, {})).status === 409);
  await call("collector", `${path}/join`, {});
  await call("payer", `${path}/join`, {});
  const race = await Promise.all([call("extra1", `${path}/join`, {}), call("extra2", `${path}/join`, {})]);
  check("two people racing for the last place: exactly one gets it", race.map((r) => r.status).sort().join() === "200,409", race.map((r) => r.status).join());
  check("only the organiser can start", (await call("payer", `${path}/start`, {})).status === 403);

  const starts = await Promise.all([call("organiser", `${path}/start`, {}), call("organiser", `${path}/start`, {})]);
  check("a double-tapped start only starts once", starts.map((r) => r.status).sort().join() === "200,409", starts.map((r) => r.status).join());
  const circle = (await call("payer", path)).data.circle;
  check("with equal records the organiser collects last", circle.members.at(-1).username === "organiser" && circle.members[0].username === "collector");
  check("can't join after the start", (await call("outsider", `${path}/join`, {})).status === 409);
  const outside = (await call("outsider", path)).data.circle;
  check("non-members can't see wallet addresses", outside.rounds.every((r: { recipientWallet: unknown }) => r.recipientWallet === null));

  const early = await call("payer", `${path}/verify`, { round: 1 });
  check("a transfer from before the round doesn't count", early.data.verified === false);
  await db.execute({ sql: "update circles set starts_at = ? where invite_code = ?", args: [new Date(Date.parse(transfer.created_at) - 1000).toISOString(), created.data.code] });
  const both = await Promise.all([call("payer", `${path}/verify`, { round: 1 }), call("payer", `${path}/verify`, { round: 1 })]);
  const mine = both[0].data.circle?.rounds[0].payments.find((p: { me: boolean }) => p.me);
  check("finds the real transfer on Pi Testnet", both.every((r) => r.data.verified) && mine?.txid === transfer.transaction_hash, `tx ${transfer.transaction_hash}`);
  const rows = await db.execute("select count(*) n from contributions");
  check("checking twice at once records it once", Number(rows.rows[0].n) === 1);
  const other = race[0].status === 200 ? "extra1" : "extra2";
  check("another member can't claim that transfer", (await call(other, `${path}/verify`, { round: 1 })).data.verified === false);
  check("you can't pay yourself on your own round", (await call("collector", `${path}/verify`, { round: 1 })).status === 409);
  check("a round that hasn't opened can't be paid", (await call("payer", `${path}/verify`, { round: 4 })).status === 409);
  const after = (await call("payer", path)).data.circle;
  const record = (c: typeof after, who: string) => c.members.find((m: { username: string }) => m.username === who).record;
  check("the payment shows on the payer's record", after.members.find((m: { username: string }) => m.username === "payer").record.onTime === 1);

  // Forget the payment, then let a different member open the circle.
  await db.execute("delete from contributions");
  const synced = await call("organiser", `${path}/sync`, {});
  const found = synced.data.circle?.rounds[0].payments.find((p: { username: string }) => p.username === "payer");
  check("finds a payment the payer never reported", found?.txid === transfer.transaction_hash);
  check("credits it to the payer and nobody else", record(synced.data.circle, "payer").onTime === 1 && synced.data.circle.rounds[0].payments.filter((p: { txid: string | null }) => p.txid).length === 1);
  check("outsiders can't trigger a check", (await call("outsider", `${path}/sync`, {})).status === 403);

  await db.execute("delete from contributions");
  const cron = (auth?: string) => fetch(`${BASE}/api/cron/daily`, { headers: auth ? { Authorization: auth } : {} });
  check("the daily job refuses strangers", (await cron()).status === 401 && (await cron("Bearer wrong")).status === 401);
  const ran = await Promise.all([cron(`Bearer ${cronSecret}`), cron(`Bearer ${cronSecret}`)]);
  const recorded = await db.execute("select txid from contributions");
  check("the daily job finds the payment with nobody in the app, even run twice at once", ran.every((r) => r.ok) && recorded.rows.length === 1 && recorded.rows[0].txid === transfer.transaction_hash);

  check("can't leave a running circle", (await call("payer", `${path}/leave`, {})).status === 409);
  check("can't swap wallets while a circle is running", (await call("payer", "/api/me", { walletAddress: spare })).status === 409);
  check("a running circle can't be repeated", (await call("payer", `${path}/again`, {})).status === 409);
  await db.execute({ sql: "update circles set starts_at = ? where invite_code = ?", args: [new Date(Date.now() - 30 * 864e5).toISOString(), created.data.code] });
  const again = await Promise.all([call("payer", `${path}/again`, {}), call("collector", `${path}/again`, {})]);
  check("two members repeating a finished circle get the same next one", again.every((r) => r.status === 201) && again[0].data.code === again[1].data.code);
  const nextPath = `/api/circles/${again[0].data.code}`;
  const next = (await call("payer", nextPath)).data.circle;
  check("the next circle has one member and the same terms", next.members.length === 1 && next.amountUnits === circle.amountUnits && next.size === circle.size);
  const [lead, guest] = next.isOrganiser ? ["payer", "collector"] : ["collector", "payer"];
  await call(guest, `${nextPath}/join`, {});
  check("a member can leave before the start", (await call(guest, `${nextPath}/leave`, {})).status === 200 && (await call(lead, nextPath)).data.circle.members.length === 1);
  check("the organiser can cancel before the start", (await call(lead, `${nextPath}/leave`, {})).status === 200 && (await call(lead, nextPath)).status === 404);

  check("rejects a mistyped wallet address", (await call("outsider", "/api/me", { walletAddress: `${others[3].slice(0, -1)}${others[3].endsWith("A") ? "B" : "A"}` })).status === 422);
  check("rejects a wallet linked to someone else", (await call("outsider", "/api/me", { walletAddress: others[0] })).status === 409);
  check("saves a wallet address by hand", (await call("outsider", "/api/me", { walletAddress: spare })).data.wallet === spare);
}

async function run() {
const server = spawn("pnpm", ["exec", "next", "start", "-p", String(PORT)], { env, stdio: "ignore", detached: true });
try {
  for (let i = 0; ; i++) {
    if (await fetch(`${BASE}/privacy`).then((r) => r.ok, () => false)) break;
    if (i > 60) throw new Error("App did not start. Run `pnpm build` first.");
    await new Promise((r) => setTimeout(r, 250));
  }
  await main();
} catch (e) {
  failed++;
  log(`ERROR ${e instanceof Error ? e.message : e}`);
} finally {
  if (server.pid) process.kill(-server.pid);
  rmSync(dir, { recursive: true, force: true });
}
const total = lines.filter((l) => /^(PASS|FAIL)/.test(l)).length;
log(`${total - lines.filter((l) => l.startsWith("FAIL")).length}/${total} checks passed`);
if (total > 0) writeFileSync("docs/evidence/e2e-testnet.txt", lines.join("\n") + "\n");
process.exit(failed ? 1 : 0);
}
void run();
