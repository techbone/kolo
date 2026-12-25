"use client";

import { CircleAlert, LoaderCircle } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { useSession } from "./session";

const button =
  "inline-flex h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50";
export const primaryButton = `${button} bg-accent text-accent-ink`;
export const secondaryButton = `${button} border border-line bg-surface text-ink`;

export function Button({ busy, secondary, children, ...props }: ComponentProps<"button"> & { busy?: boolean; secondary?: boolean }) {
  return (
    <button {...props} disabled={props.disabled || busy} className={secondary ? secondaryButton : primaryButton}>
      {busy && <LoaderCircle className="size-4 animate-spin" strokeWidth={1.75} />}
      {children}
    </button>
  );
}

export function Notice({ tone = "danger", children }: { tone?: "danger" | "warn"; children: ReactNode }) {
  return (
    <p
      role="alert"
      className={`flex items-start gap-2 rounded-[var(--radius-control)] px-3 py-2.5 text-sm ${
        tone === "danger" ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn"
      }`}
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
      <span>{children}</span>
    </p>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <p className="flex items-center gap-2 py-10 text-sm text-ink-2">
      <LoaderCircle className="size-4 animate-spin" strokeWidth={1.75} /> {label}
    </p>
  );
}

export function SignIn() {
  const { state, error, signIn } = useSession();
  return (
    <div className="space-y-3">
      <Button onClick={() => signIn()} busy={state === "connecting"}>
        {state === "connecting" ? "Waiting for Pi" : "Continue with Pi"}
      </Button>
      {error && <Notice>{error}</Notice>}
      <p className="text-xs text-ink-3">Kolo sees your Pi username and wallet address. It can never move your Pi.</p>
    </div>
  );
}
