"use client";

import { useState } from "react";
import { useSession } from "./session";
import { Button, Notice } from "./ui";

/** Shown wherever a wallet address is required and Pi hasn't shared one. */
export function WalletSetup() {
  const { signIn, state, saveWallet } = useSession();
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await saveWallet(address);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that address");
      setBusy(false);
    }
  }

  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <h2 className="font-display text-base font-semibold">Add your wallet address</h2>
      <p className="mt-1 text-sm leading-relaxed text-ink-2">
        Members pay you at this address, and Kolo looks for payments you send from it. You need one to create or join a circle.
      </p>
      <div className="mt-4">
        <Button onClick={() => signIn()} busy={state === "connecting"}>Get it from Pi</Button>
      </div>
      <form className="mt-4 border-t border-line pt-4" onSubmit={(e) => (e.preventDefault(), void save())}>
        <label htmlFor="wallet" className="text-sm font-medium">Or paste it from Pi Wallet</label>
        <textarea
          id="wallet" value={address} onChange={(e) => setAddress(e.target.value)} rows={2} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="G…"
          className="mt-2 w-full resize-none break-all rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2.5 font-mono text-base placeholder:text-ink-3"
        />
        <p className="mt-1 mb-3 text-xs text-ink-3">The address starts with G. Never share your passphrase, with Kolo or anyone else.</p>
        {error && <div className="mb-3"><Notice>{error}</Notice></div>}
        <Button secondary type="submit" busy={busy} disabled={!address.trim()}>Save address</Button>
      </form>
    </section>
  );
}
