"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { CircleSummary } from "@/lib/circles/service";
import { unitsToPi } from "@/lib/ledger/amount";
import { shortHash } from "@/lib/pi/explorer";
import { REMINDERS, useSession } from "./session";
import { Button, Loading, Notice, primaryButton, secondaryButton, SignIn } from "./ui";
import { WalletSetup } from "./wallet-setup";

export function Home() {
  const { session } = useSession();
  return session ? <MyCircles username={session.username} wallet={session.wallet} /> : <Welcome />;
}

function Welcome() {
  return (
    <div className="pt-6">
      <h1 className="font-display text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] sm:text-[40px]">
        Your savings circle, with nobody holding the money.
      </h1>
      <p className="mt-4 text-base leading-relaxed text-ink-2">
        Each round, everyone pays one member directly, Pi wallet to Pi wallet. Kolo keeps the turns and checks every
        payment on the Pi blockchain.
      </p>
      <Example />
      <div className="mt-6">
        <SignIn />
      </div>
      <Link href="/example" className={`${secondaryButton} mt-4`}>Try an example circle</Link>
      <p className="mt-8 border-t border-line pt-4 text-sm leading-relaxed text-ink-2">
        You may know it as ajo, esusu, adashe, susu, chama, paluwagan, hụi, arisan or tanda.
      </p>
    </div>
  );
}

/** A worked example, labelled as one, so the rules are clear before signing in. */
function Example() {
  const rows = [
    ["Round 1", "Ada collects", "15 Pi"],
    ["Round 2", "Bayo collects", "15 Pi"],
    ["Round 3", "Chidi collects", "15 Pi"],
    ["Round 4", "Dayo collects", "15 Pi"],
  ];
  return (
    <figure className="mt-6 rounded-[var(--radius-card)] border border-line bg-surface">
      <figcaption className="border-b border-line px-4 py-3 text-sm text-ink-2">Example: 4 people, 5 Pi a week</figcaption>
      <ol className="divide-y divide-line">
        {rows.map(([round, who, pot]) => (
          <li key={round} className="grid grid-cols-[5rem_1fr_auto] px-4 py-2.5 text-sm">
            <span className="text-ink-3">{round}</span>
            <span>{who}</span>
            <span className="font-mono tabular-nums">{pot}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

function MyCircles({ username, wallet }: { username: string; wallet: string | null }) {
  const { api } = useSession();
  const [circles, setCircles] = useState<CircleSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ circles: CircleSummary[] }>("/api/circles").then(
      (r) => (setCircles(r.circles), setError(null)),
      (e) => setError(e.message),
    );
  }, [api]);
  useEffect(load, [load]);

  return (
    <div className="space-y-6 pt-4">
      <div>
        <h1 className="font-display text-[28px] font-semibold tracking-[-0.02em]">Your circles</h1>
        <p className="font-mono text-sm text-ink-2">@{username}</p>
        {wallet && <p className="mt-1 text-xs text-ink-3">Members pay you at <span className="font-mono">{shortHash(wallet, 6, 6)}</span></p>}
      </div>
      {!wallet && <WalletSetup />}
      {error && (
        <div className="space-y-3">
          <Notice>{error}</Notice>
          <Button secondary onClick={load}>Try again</Button>
        </div>
      )}
      {!circles && !error && <Loading label="Loading your circles" />}
      {circles?.length === 0 && (
        <p className="rounded-[var(--radius-card)] border border-line bg-surface px-4 py-6 text-sm leading-relaxed text-ink-2">
          No circles yet. Start one with people you know, or enter the code someone sent you.
        </p>
      )}
      {circles && circles.length > 0 && (
        <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
          {circles.map((c) => (
            <li key={c.code}>
              <Link href={`/c/${c.code}`} className="flex items-center gap-3 px-4 py-3.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{c.name}</span>
                  <span className="block text-xs text-ink-2">
                    <span className="font-mono tabular-nums">{unitsToPi(c.amountUnits)} Pi</span> {c.cadence} ·{" "}
                    {c.status === "forming" ? `${c.memberCount} of ${c.size} joined` : c.ended ? "Finished" : `Round ${c.currentRound} of ${c.size}`}
                  </span>
                </span>
                {c.owed > 0 && (
                  <span className={`rounded-full px-2 py-1 text-xs ${c.overdue ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn"}`}>
                    {c.overdue ? "Overdue" : "Pay now"}
                  </span>
                )}
                <ChevronRight className="size-4 text-ink-3" strokeWidth={1.75} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/new" className={primaryButton}>Start a circle</Link>
      <Reminders />
      <JoinByCode />
    </div>
  );
}

function Reminders() {
  const { session, signIn, stopReminders, state, error } = useSession();
  const [failed, setFailed] = useState(false);
  if (!session || session.reminders === null) return null;
  const on = session.reminders;
  return (
    <div className="border-t border-line pt-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm">
          Payment reminders <span className="text-ink-3">{on ? "on" : "off"}</span>
        </p>
        <button
          type="button" disabled={state === "connecting"}
          onClick={() => (setFailed(false), on ? stopReminders().catch(() => setFailed(true)) : signIn([REMINDERS]))}
          className="h-11 px-2 text-sm font-medium text-accent disabled:opacity-50"
        >
          {on ? "Turn off" : "Turn on"}
        </button>
      </div>
      {(failed || error) && <Notice>{error ?? "Couldn't turn reminders off. Try again."}</Notice>}
    </div>
  );
}

function JoinByCode() {
  const router = useRouter();
  const [code, setCode] = useState("");
  return (
    <form className="border-t border-line pt-6" onSubmit={(e) => (e.preventDefault(), router.push(`/c/${encodeURIComponent(code.trim().toUpperCase())}`))}>
      <label htmlFor="code" className="text-sm font-medium">Have an invite code?</label>
      <div className="mt-2 grid grid-cols-[1fr_auto] gap-2">
        <input
          id="code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" placeholder="A1B2C3D4E5"
          className="h-12 min-w-0 rounded-[var(--radius-control)] border border-line bg-surface px-3 font-mono text-base uppercase placeholder:text-ink-3"
        />
        <Button secondary type="submit" disabled={!code.trim()}>Open</Button>
      </div>
    </form>
  );
}
