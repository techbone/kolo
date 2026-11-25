"use client";

import { Check, CircleAlert, ExternalLink, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { unitsToPi } from "@/lib/ledger/amount";
import { authenticate, NotInPiBrowser, pay, type PayStep } from "@/lib/pi/client";
import { explorerTxUrl, shortHash } from "@/lib/pi/explorer";
import type { AppNetwork } from "@/lib/pi/types";

type PaymentView = {
  id: string;
  status: "approved" | "completed" | "cancelled" | "failed";
  amountUnits: number;
  txid: string | null;
  network: AppNetwork;
};

type Auth =
  | { state: "idle" }
  | { state: "connecting" }
  | { state: "ready"; token: string; username: string }
  | { state: "error"; message: string };

type Payment =
  | { state: "idle" }
  | { state: "running"; step: PayStep }
  | { state: "done"; result: PaymentView }
  | { state: "error"; step: PayStep; message: string };

const STEPS: { key: PayStep; label: string; hint: string }[] = [
  { key: "approve", label: "Approve", hint: "Kolo checks the amount and approves it with Pi" },
  { key: "sign", label: "Sign", hint: "You confirm the payment in your Pi Wallet" },
  { key: "confirm", label: "Confirm", hint: "Kolo reports the transaction to Pi" },
  { key: "verified", label: "Verified", hint: "Pi confirms it on the blockchain" },
];

async function post<T>(path: string, body: unknown, token?: string): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.problems?.join("; ") || data.error || `Request failed (${res.status})`);
  return data as T;
}

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

export function RailsCheck({ network, sandbox }: { network: AppNetwork; sandbox: boolean }) {
  const [auth, setAuth] = useState<Auth>({ state: "idle" });
  const [payment, setPayment] = useState<Payment>({ state: "idle" });

  async function signIn() {
    setAuth({ state: "connecting" });
    try {
      const { accessToken, incomplete } = await authenticate(sandbox);
      const session = await post<{ token: string; user: { username: string } }>("/api/auth/pi", { accessToken });
      // Pi refuses new payments while one is incomplete, so clear those first.
      for (const p of incomplete) {
        await post("/api/payments/incomplete", { paymentId: p.identifier }, session.token).catch(() => undefined);
      }
      setAuth({ state: "ready", token: session.token, username: session.user.username });
    } catch (e) {
      setAuth({
        state: "error",
        message: e instanceof NotInPiBrowser ? "Open Kolo in Pi Browser (or the Pi sandbox) to sign in." : message(e),
      });
    }
  }

  async function payTest() {
    if (auth.state !== "ready") return;
    let current: PayStep = "approve";
    const onStep = (step: PayStep) => {
      current = step;
      setPayment({ state: "running", step });
    };
    try {
      const result = await pay(
        sandbox,
        { amount: 0.01, memo: "Kolo rails check", metadata: { kind: "test" } },
        {
          approve: async (paymentId) => {
            await post("/api/payments/approve", { paymentId }, auth.token);
          },
          complete: async (paymentId, txid) =>
            (await post<{ payment: PaymentView }>("/api/payments/complete", { paymentId, txid }, auth.token)).payment,
        },
        onStep,
      );
      setPayment({ state: "done", result });
    } catch (e) {
      setPayment({ state: "error", step: current, message: message(e) });
    }
  }

  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-surface">
      <header className="flex items-baseline justify-between gap-4 border-b border-line px-5 py-4">
        <h2 className="font-display text-base font-semibold tracking-[-0.01em]">Rails check</h2>
        <span className="text-xs text-ink-3">2 steps · about a minute</span>
      </header>

      <ol className="divide-y divide-line">
        <li className="px-5 py-5">
          <StepHeading index={1} done={auth.state === "ready"} title="Sign in with Pi" />
          <div className="mt-3 pl-9">
            {auth.state === "ready" ? (
              <p className="text-sm text-ink-2">
                Signed in as <span className="font-mono text-ink">@{auth.username}</span>
              </p>
            ) : (
              <>
                <p className="text-sm text-ink-2">Kolo only sees your Pi username. No email, no phone number.</p>
                <button
                  onClick={signIn}
                  disabled={auth.state === "connecting"}
                  className="mt-4 inline-flex h-11 items-center gap-2 rounded-[var(--radius-control)] bg-ink px-4 text-sm font-medium text-bg transition-opacity disabled:opacity-60"
                >
                  {auth.state === "connecting" && <LoaderCircle className="size-4 animate-spin" strokeWidth={1.75} />}
                  {auth.state === "connecting" ? "Waiting for Pi…" : "Continue with Pi"}
                </button>
                {auth.state === "error" && <ErrorLine text={auth.message} />}
              </>
            )}
          </div>
        </li>

        <li className={`px-5 py-5 ${auth.state === "ready" ? "" : "opacity-50"}`}>
          <StepHeading index={2} done={payment.state === "done" && payment.result.status === "completed"} title="Send a 0.01 Pi test payment" />
          <div className="mt-3 pl-9">
            <p className="text-sm text-ink-2">
              The same path every contribution takes. It goes to Kolo&apos;s app wallet on{" "}
              {network === "testnet" ? "Testnet, so it costs nothing real" : "Mainnet"}.
            </p>

            {payment.state !== "idle" && <StepTrack payment={payment} />}

            {payment.state === "done" && <Receipt result={payment.result} />}
            {payment.state === "error" && <ErrorLine text={payment.message} />}

            {(payment.state === "idle" || payment.state === "error") && (
              <button
                onClick={payTest}
                disabled={auth.state !== "ready"}
                className="mt-4 inline-flex h-11 items-center gap-2 rounded-[var(--radius-control)] bg-accent px-4 text-sm font-medium text-accent-ink disabled:cursor-not-allowed"
              >
                {payment.state === "error" ? "Try again" : "Pay"}{" "}
                <span className="font-mono tabular">0.01 Pi</span>
              </button>
            )}
          </div>
        </li>
      </ol>
    </section>
  );
}

function StepHeading({ index, done, title }: { index: number; done: boolean; title: string }) {
  return (
    <div className="flex items-center gap-3">
      <span
        className={`grid size-6 place-items-center rounded-full border font-mono text-xs tabular ${
          done ? "border-accent bg-accent text-accent-ink" : "border-line text-ink-2"
        }`}
      >
        {done ? <Check className="size-3.5" strokeWidth={2.25} /> : index}
      </span>
      <h3 className="text-sm font-medium">{title}</h3>
    </div>
  );
}

function StepTrack({ payment }: { payment: Exclude<Payment, { state: "idle" }> }) {
  const order = STEPS.map((s) => s.key);
  const reached =
    payment.state === "done"
      ? payment.result.status === "completed"
        ? order.length
        : order.indexOf("verified")
      : order.indexOf(payment.step);

  return (
    <ol className="mt-4 grid grid-cols-4 gap-2">
      {STEPS.map((s, i) => {
        const failed = payment.state === "error" && i === reached;
        const active = payment.state === "running" && i === reached;
        const done = i < reached;
        return (
          <li key={s.key} title={s.hint}>
            <div
              className={`h-1 rounded-full ${
                failed ? "bg-danger" : done ? "bg-accent" : active ? "bg-ink-3 animate-pulse" : "bg-line"
              }`}
            />
            <p className={`mt-2 text-xs ${failed ? "text-danger" : done || active ? "text-ink" : "text-ink-3"}`}>
              {s.label}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function Receipt({ result }: { result: PaymentView }) {
  const verified = result.status === "completed";
  return (
    <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-[var(--radius-control)] bg-surface-2 px-4 py-3 text-sm">
      <dt className="text-ink-3">Status</dt>
      <dd className={verified ? "text-accent" : "text-warn"}>
        {verified ? "Verified on-chain" : "Submitted, waiting for Pi to verify"}
      </dd>
      <dt className="text-ink-3">Amount</dt>
      <dd className="font-mono tabular">{unitsToPi(result.amountUnits)} Pi</dd>
      <dt className="text-ink-3">Payment</dt>
      <dd className="truncate font-mono text-ink-2">{shortHash(result.id)}</dd>
      {result.txid && (
        <>
          <dt className="text-ink-3">Tx</dt>
          <dd>
            <a
              href={explorerTxUrl(result.network, result.txid)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
            >
              {shortHash(result.txid, 8, 8)}
              <ExternalLink className="size-3.5" strokeWidth={1.75} />
            </a>
          </dd>
        </>
      )}
    </dl>
  );
}

function ErrorLine({ text }: { text: string }) {
  return (
    <p className="mt-3 flex items-start gap-2 rounded-[var(--radius-control)] bg-danger-soft px-3 py-2 text-sm text-danger">
      <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
      {text}
    </p>
  );
}
