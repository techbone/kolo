"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { piToUnits, unitsToPi } from "@/lib/ledger/amount";
import { CADENCES, MAX_SIZE, MIN_SIZE, type Cadence } from "@/lib/ledger/circle";
import { useSession } from "./session";
import { Button, Notice, SignIn } from "./ui";
import { WalletSetup } from "./wallet-setup";

const field = "mt-2 h-12 w-full rounded-[var(--radius-control)] border border-line bg-surface px-3 text-base placeholder:text-ink-3";
const PERIOD: Record<Cadence, string> = { daily: "days", weekly: "weeks", monthly: "months" };

export function NewCircle() {
  const router = useRouter();
  const { session, api } = useSession();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("1");
  const [cadence, setCadence] = useState<Cadence>("weekly");
  const [size, setSize] = useState("5");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const people = Number(size);
  let pot: string | null = null;
  try {
    if (Number.isInteger(people) && people >= MIN_SIZE && people <= MAX_SIZE) pot = unitsToPi(piToUnits(amount) * (people - 1));
  } catch {}

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const { code } = await api<{ code: string }>("/api/circles", { name, amount, cadence, size: people });
      router.push(`/c/${code}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't create the circle");
      setBusy(false);
    }
  }

  return (
    <div className="pt-4">
      <h1 className="font-display text-[28px] font-semibold tracking-[-0.02em]">Start a circle</h1>
      {!session ? (
        <div className="mt-6"><SignIn /></div>
      ) : !session.wallet ? (
        <div className="mt-6"><WalletSetup /></div>
      ) : (
        <form className="mt-6 space-y-5" onSubmit={(e) => (e.preventDefault(), void submit())}>
          <label className="block text-sm font-medium">
            Name
            <input className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Balogun traders" required />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-medium">
              Each person pays (Pi)
              <input className={`${field} font-mono tabular-nums`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </label>
            <label className="block text-sm font-medium">
              People
              <input className={`${field} font-mono tabular-nums`} inputMode="numeric" value={size} onChange={(e) => setSize(e.target.value)} required />
            </label>
          </div>
          <fieldset>
            <legend className="text-sm font-medium">How often</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {CADENCES.map((c) => (
                <label key={c} className="flex h-12 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface text-sm capitalize has-checked:border-accent has-checked:bg-accent-soft has-checked:text-accent has-focus-visible:outline-2">
                  <input type="radio" name="cadence" className="sr-only" checked={cadence === c} onChange={() => setCadence(c)} />
                  {c}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="border-y border-line py-4 text-sm leading-relaxed text-ink-2">
            {pot ? (
              <>Each round one person collects <span className="font-mono tabular-nums text-ink">{pot} Pi</span>. Everyone has collected after {people} {PERIOD[cadence]}.</>
            ) : (
              `Enter an amount in Pi and between ${MIN_SIZE} and ${MAX_SIZE} people.`
            )}
          </p>
          {error && <Notice>{error}</Notice>}
          <Button type="submit" busy={busy} disabled={!pot || name.trim().length < 2}>Create and invite people</Button>
        </form>
      )}
    </div>
  );
}
