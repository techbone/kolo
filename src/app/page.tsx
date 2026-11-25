import { RailsCheck } from "@/components/rails-check";
import type { AppNetwork } from "@/lib/pi/types";

const network: AppNetwork = process.env.PI_NETWORK === "mainnet" ? "mainnet" : "testnet";
const sandbox = process.env.NEXT_PUBLIC_PI_SANDBOX === "true";

const TRADITIONS = ["ajo", "esusu", "susu", "paluwagan", "hụi", "arisan", "chama", "tanda", "committee"];

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5">
      <header className="flex items-center justify-between py-5">
        <span className="font-display text-xl font-bold tracking-[-0.03em]">kolo</span>
        <span className="rounded-full border border-line px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-ink-2">
          {network}
          {sandbox ? " · sandbox" : ""}
        </span>
      </header>

      <main className="flex-1 pb-12 pt-6">
        <h1 className="font-display text-[28px] font-semibold leading-[1.15] sm:text-[40px] tracking-tight">
          Savings circles where nobody holds the pot.
        </h1>
        <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink-2">
          Put in each round, take the whole pot on your turn. Every contribution and payout is a Pi
          transaction anyone can check, and every member is a verified Pi user.
        </p>
        <p className="mt-4 text-xs leading-relaxed text-ink-3">
          Works the way you already save: {TRADITIONS.join(" · ")}
        </p>

        <div className="mt-10">
          <RailsCheck network={network} sandbox={sandbox} />
        </div>

        <p className="mt-4 text-xs leading-relaxed text-ink-3">
          Circles open after this check passes on {network === "testnet" ? "Testnet" : "Mainnet"}. Amounts are in Pi
          only.
        </p>
      </main>

      <footer className="border-t border-line py-5 text-xs text-ink-3">Built for Pi Next 2026</footer>
    </div>
  );
}
