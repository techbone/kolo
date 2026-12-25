"use client";

import Link from "next/link";
import { useState } from "react";
import { exampleCircle } from "@/lib/circles/example";
import { CircleDetail } from "./circle-screen";
import { Button, primaryButton } from "./ui";

export default function Example() {
  const [startedAt] = useState(() => new Date(Date.now() - 26 * 3_600_000));
  const [days, setDays] = useState(0);
  const [paid, setPaid] = useState<number[]>([]);
  const circle = exampleCircle(startedAt, days, paid);
  const last = circle.currentRound === circle.size;

  return (
    <div className="pt-4">
      <section className="rounded-[var(--radius-card)] border border-line bg-surface-2 p-4">
        <p className="text-sm font-medium">Example circle</p>
        <p className="mt-1 text-sm leading-relaxed text-ink-2">
          These people and payments are made up, and no Pi moves. Pay a round, or let a day pass without paying and see what the others would see.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button secondary onClick={() => setDays(days + 1)} disabled={last}>{last ? "Last round" : "Skip a day"}</Button>
          <Button secondary onClick={() => (setDays(0), setPaid([]))} disabled={days === 0 && paid.length === 0}>Reset</Button>
        </div>
      </section>
      <CircleDetail circle={circle} onVerify={async (round) => (setPaid([...paid, round]), true)} />
      <Link href="/" className={`${primaryButton} mt-6`}>Start your own</Link>
    </div>
  );
}
