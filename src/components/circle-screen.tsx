"use client";

import { Check, Copy, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { CircleView } from "@/lib/circles/view";
import { unitsToPi } from "@/lib/ledger/amount";
import type { PaymentStatus, Reliability } from "@/lib/ledger/circle";
import { share } from "@/lib/pi/client";
import { explorerTxUrl, shortHash } from "@/lib/pi/explorer";
import { useSession } from "./session";
import { Button, Loading, Notice, primaryButton, SignIn } from "./ui";
import { WalletSetup } from "./wallet-setup";

type Round = CircleView["rounds"][number];
const day = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function CircleScreen({ code }: { code: string }) {
  const { session, api } = useSession();
  const [circle, setCircle] = useState<CircleView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const path = `/api/circles/${encodeURIComponent(code)}`;

  const load = useCallback(() => {
    api<{ circle: CircleView }>(path).then((r) => (setCircle(r.circle), setError(null)), (e) => setError(e.message));
  }, [api, path]);
  useEffect(() => {
    if (session) load();
  }, [session, load]);

  // Look for payments on opening the circle and on coming back from Pi Wallet.
  // Failures stay quiet here: the button on the pay card reports them.
  const watching = circle?.status === "active" && circle.isMember;
  useEffect(() => {
    if (!watching) return;
    const sync = () => {
      if (document.visibilityState !== "visible") return;
      api<{ circle: CircleView }>(`${path}/sync`, {}).then((r) => setCircle(r.circle), () => undefined);
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [watching, api, path]);

  if (!session) {
    return (
      <div className="space-y-6 pt-6">
        <h1 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.02em]">You&apos;ve been invited to a savings circle</h1>
        <p className="text-base leading-relaxed text-ink-2">Sign in to see who&apos;s in it and what it costs before you join.</p>
        <SignIn />
      </div>
    );
  }
  if (!circle) {
    if (!error) return <Loading label="Loading circle" />;
    return <div className="space-y-3 pt-6"><Notice>{error}</Notice><Button secondary onClick={load}>Try again</Button></div>;
  }

  const verify = async (round: number) => {
    const result = await api<{ verified: boolean; circle: CircleView }>(`${path}/verify`, { round });
    if (result.verified) setCircle(result.circle);
    return result.verified;
  };
  return (
    <CircleDetail circle={circle} onVerify={verify}>
      {error && <Notice>{error}</Notice>}
      {circle.status === "forming" && <Forming circle={circle} path={path} onChange={setCircle} />}
      {circle.ended && circle.isMember && <Again circle={circle} path={path} />}
    </CircleDetail>
  );
}

/** `onVerify` resolves to whether the payment was found. */
export function CircleDetail({ circle, onVerify, children }: { circle: CircleView; onVerify: (round: number) => Promise<boolean>; children?: ReactNode }) {
  const pot = unitsToPi(circle.amountUnits * ((circle.status === "forming" ? circle.size : circle.members.length) - 1));
  const dues = circle.rounds.filter((r) => r.payments.some((p) => p.me && (p.status === "due" || p.status === "overdue")));

  return (
    <div className="space-y-6 pt-4">
      <div>
        <h1 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.02em]">{circle.name}</h1>
        <p className="mt-1 text-sm text-ink-2">
          <span className="font-mono tabular-nums">{unitsToPi(circle.amountUnits)} Pi</span> {circle.cadence} · collect{" "}
          <span className="font-mono tabular-nums">{pot} Pi</span> on your turn
        </p>
      </div>
      {circle.status === "completed" && (
        <p className="rounded-[var(--radius-card)] bg-accent-soft px-4 py-3 text-sm text-accent">Finished. Everyone paid and everyone collected.</p>
      )}
      {circle.ended && circle.status !== "completed" && (
        <p className="rounded-[var(--radius-card)] border border-line bg-surface px-4 py-3 text-sm text-ink-2">Every round is over, but some payments are still missing.</p>
      )}
      {dues.map((r) => <PayCard key={r.number} circle={circle} round={r} onVerify={onVerify} />)}
      {children}
      {circle.status === "active" && !circle.ended && circle.isMember && dues.length === 0 && <NothingDue circle={circle} />}

      <Members circle={circle} />
      {circle.rounds.length > 0 && <Rounds circle={circle} />}
    </div>
  );
}

function Again({ circle, path }: { circle: CircleView; path: string }) {
  const { api } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function again() {
    setBusy(true);
    try {
      router.push(`/c/${(await api<{ code: string }>(`${path}/again`, {})).code}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <h2 className="font-display text-base font-semibold">{circle.nextCode ? "The next circle is open" : "Go again?"}</h2>
      <p className="text-sm leading-relaxed text-ink-2">
        {circle.nextCode
          ? "Same amount and schedule. Join before it starts."
          : "Same amount and schedule, with new turns. People who paid on time collect earlier."}
      </p>
      {circle.nextCode ? <Link href={`/c/${circle.nextCode}`} className={primaryButton}>See the next circle</Link> : <Button onClick={again} busy={busy}>Start the next circle</Button>}
      {error && <Notice>{error}</Notice>}
    </section>
  );
}

function Forming({ circle, path, onChange }: { circle: CircleView; path: string; onChange: (c: CircleView) => void }) {
  const { api, sandbox, session } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState<"join" | "start" | "leave" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function leave() {
    setBusy("leave");
    setError(null);
    try {
      await api(`${path}/leave`, {});
      router.push("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
      setBusy(null);
    }
  }

  async function act(action: "join" | "start") {
    setBusy(action);
    setError(null);
    try {
      onChange((await api<{ circle: CircleView }>(`${path}/${action}`, {})).circle);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const invite = () =>
    share(
      sandbox,
      `Join ${circle.name} on Kolo`,
      `Join my savings circle "${circle.name}" on Kolo: ${unitsToPi(circle.amountUnits)} Pi ${circle.cadence}. Open Kolo in Pi Browser and enter code ${circle.code}, or go to ${window.location.origin}/c/${circle.code}`,
    ).catch(() => setError(`Couldn't open sharing. Send them this code: ${circle.code}`));

  return (
    <section className="space-y-4 rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <p className="text-sm">
        <span className="font-mono tabular-nums">{circle.members.length} of {circle.size}</span> people have joined.
      </p>
      {!circle.isMember ? (
        <>
          <ul className="list-disc space-y-1 pl-4 text-sm leading-relaxed text-ink-2">
            <li>You pay the person collecting, straight from your Pi wallet.</li>
            <li>Kolo can&apos;t refund you or force anyone to pay. Join people you trust, or check their record below.</li>
            <li>Members will see your username, wallet address and payment record.</li>
          </ul>
          {session?.wallet || circle.members.length >= circle.size ? (
            <Button onClick={() => act("join")} busy={busy === "join"} disabled={circle.members.length >= circle.size}>
              {circle.members.length >= circle.size ? "This circle is full" : "Join this circle"}
            </Button>
          ) : (
            <WalletSetup />
          )}
        </>
      ) : (
        <>
          <div className="flex items-center justify-between rounded-[var(--radius-control)] bg-surface-2 pl-3">
            <span className="text-sm text-ink-2">Code <span className="font-mono text-ink">{circle.code}</span></span>
            <CopyButton value={circle.code} label="Copy code" />
          </div>
          <Button secondary={circle.isOrganiser && circle.members.length > 1} onClick={invite}>Invite people</Button>
          {circle.isOrganiser ? (
            <>
              <Button onClick={() => act("start")} busy={busy === "start"} disabled={circle.members.length < 2}>
                Start with {circle.members.length} {circle.members.length === 1 ? "person" : "people"}
              </Button>
              <p className="text-xs leading-relaxed text-ink-2">
                Starting closes the circle to new members and sets the turns. People with the best payment record collect first. If records are equal, the organiser collects last.
              </p>
            </>
          ) : (
            <p className="text-xs text-ink-2">Waiting for the organiser to start the circle.</p>
          )}
          {confirming ? (
            <div className="space-y-3 border-t border-line pt-4">
              <p className="text-sm">{circle.isOrganiser ? "Cancel this circle for everyone who joined?" : "Leave this circle?"}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button secondary onClick={() => setConfirming(false)}>Keep it</Button>
                <Button secondary onClick={leave} busy={busy === "leave"}>{circle.isOrganiser ? "Cancel circle" : "Leave"}</Button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className="h-11 w-full text-sm text-ink-2 underline decoration-line underline-offset-4">
              {circle.isOrganiser ? "Cancel this circle" : "Leave this circle"}
            </button>
          )}
        </>
      )}
      {error && <Notice>{error}</Notice>}
    </section>
  );
}

function PayCard({ circle, round, onVerify }: { circle: CircleView; round: Round; onVerify: (round: number) => Promise<boolean> }) {
  const [busy, setBusy] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const overdue = round.payments.some((p) => p.me && p.status === "overdue");
  const amount = unitsToPi(circle.amountUnits);

  async function verify() {
    setBusy(true);
    setNotFound(false);
    setError(null);
    try {
      if (!(await onVerify(round.number))) setNotFound(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't check the blockchain");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`rounded-[var(--radius-card)] border bg-surface ${overdue ? "border-danger" : "border-line"}`}>
      <header className="border-b border-line px-4 py-3">
        <h2 className="font-display text-base font-semibold">
          Pay <span className="font-mono tabular-nums">{amount} Pi</span> to <span className="font-mono">@{round.recipient}</span>
        </h2>
        <p className={`text-xs ${overdue ? "text-danger" : "text-ink-2"}`}>
          Round {round.number} of {circle.size} · {overdue ? "was due" : "due"} {day(round.dueAt)}
        </p>
      </header>
      <ol className="space-y-4 p-4 text-sm">
        <li>
          <p className="font-medium">1. Copy their wallet address</p>
          {round.recipientWallet ? (
            <div className="mt-2 flex items-center rounded-[var(--radius-control)] bg-surface-2 pl-3">
              <span className="min-w-0 flex-1 break-all py-2 font-mono text-xs leading-relaxed select-all">{round.recipientWallet}</span>
              <CopyButton value={round.recipientWallet} label="Copy wallet address" />
            </div>
          ) : (
            <p className="mt-1 text-ink-2">In a real circle, @{round.recipient}&apos;s address is here.</p>
          )}
        </li>
        <li>
          <p className="font-medium">2. Send exactly <span className="font-mono tabular-nums">{amount} Pi</span> in Pi Wallet</p>
          <p className="mt-1 text-ink-2">Use the wallet you signed in with{circle.network === "testnet" && ", on Testnet"}.</p>
        </li>
        <li className="space-y-3">
          <div>
            <p className="font-medium">3. Come back here</p>
            <p className="mt-1 text-ink-2">Kolo looks for your payment when you return. You can also check yourself.</p>
          </div>
          <Button onClick={verify} busy={busy}>{busy ? "Checking the Pi blockchain" : "I've paid, check now"}</Button>
          {notFound && (
            <Notice tone="warn">
              No matching payment yet. It can take a few seconds. If it&apos;s still missing, check that you sent exactly {amount} Pi to the address above.
            </Notice>
          )}
          {error && <Notice>{error}</Notice>}
        </li>
      </ol>
    </section>
  );
}

function NothingDue({ circle }: { circle: CircleView }) {
  const now = circle.rounds.find((r) => r.number === circle.currentRound);
  if (!now) return null;
  const paid = now.payments.filter((p) => p.txid).length;
  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <h2 className="font-display text-base font-semibold">{now.mine ? "It's your turn to collect" : "You're paid up"}</h2>
      <p className="mt-1 text-sm leading-relaxed text-ink-2">
        {now.mine ? (
          <><span className="font-mono tabular-nums">{paid} of {now.payments.length}</span> members have paid you. The Pi is already in your wallet.</>
        ) : (
          <>Round {now.number} of {circle.size} closes {day(now.dueAt)}.</>
        )}
      </p>
    </section>
  );
}

function Members({ circle }: { circle: CircleView }) {
  return (
    <section>
      <h2 className="font-display text-base font-semibold">Members</h2>
      <ul className="mt-3 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
        {circle.members.map((m) => (
          <li key={m.username} className="flex items-center gap-3 px-4 py-3 text-sm">
            {m.slot && <span className="w-5 font-mono text-xs tabular-nums text-ink-3">{m.slot}</span>}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-mono">@{m.username}{m.me && <span className="font-sans text-ink-3"> (you)</span>}</span>
              {m.organiser && <span className="block text-xs text-ink-3">Organiser</span>}
            </span>
            <Record record={m.record} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Record({ record: { onTime, late, missed } }: { record: Reliability }) {
  if (onTime + late + missed === 0) return <span className="text-xs text-ink-3">No history yet</span>;
  return (
    <span className="text-right text-xs">
      <span className="block text-ink-2"><span className="font-mono tabular-nums">{onTime}</span> on time</span>
      {late > 0 && <span className="block text-warn"><span className="font-mono tabular-nums">{late}</span> late</span>}
      {missed > 0 && <span className="block text-danger"><span className="font-mono tabular-nums">{missed}</span> missed</span>}
    </span>
  );
}

const STATUS: Record<PaymentStatus, [string, string]> = {
  paid: ["Verified", "text-accent"],
  paid_late: ["Paid late", "text-warn"],
  due: ["Not yet", "text-ink-2"],
  overdue: ["Missed", "text-danger"],
  upcoming: ["Upcoming", "text-ink-3"],
};

function Rounds({ circle }: { circle: CircleView }) {
  return (
    <section>
      <h2 className="font-display text-base font-semibold">Rounds</h2>
      <div className="mt-3 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
        {circle.rounds.map((r) => (
          <details key={r.number} open={r.number === circle.currentRound}>
            <summary className="grid min-h-12 cursor-pointer grid-cols-[1.5rem_1fr_auto] items-center gap-2 px-4 py-2.5 text-sm">
              <span className="font-mono text-xs tabular-nums text-ink-3">{r.number}</span>
              <span className="min-w-0">
                <span className="block truncate"><span className="font-mono">@{r.recipient}</span> collects</span>
                <span className="block text-xs text-ink-3">Due {day(r.dueAt)}</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-ink-2">
                {r.payments.filter((p) => p.status === "paid" || p.status === "paid_late").length}/{r.payments.length} paid
              </span>
            </summary>
            <ul className="space-y-1 px-4 pb-3 pl-12">
              {r.payments.map((p) => (
                <li key={p.username} className="flex min-h-11 items-center justify-between gap-3 text-xs">
                  <span className="truncate font-mono">@{p.username}</span>
                  <span className={`flex shrink-0 items-center gap-2 ${STATUS[p.status][1]}`}>
                    {STATUS[p.status][0]}
                    {p.txid && (
                      <a href={explorerTxUrl(circle.network, p.txid)} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-1 font-mono text-ink-2 underline decoration-line underline-offset-4">
                        {shortHash(p.txid, 4, 4)} <ExternalLink className="size-3" strokeWidth={1.75} />
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </section>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // The Clipboard API is often blocked inside Pi Browser's iframe.
      const area = Object.assign(document.createElement("textarea"), { value });
      document.body.append(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      if (!ok) return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <button type="button" onClick={copy} aria-label={label} className="grid size-11 shrink-0 place-items-center text-ink-2">
      {copied ? <Check className="size-4 text-accent" strokeWidth={1.75} /> : <Copy className="size-4" strokeWidth={1.75} />}
    </button>
  );
}
