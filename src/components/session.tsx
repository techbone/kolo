"use client";

import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";
import { authenticate, NotInPiBrowser } from "@/lib/pi/client";

type Session = {
  token: string; username: string; wallet: string | null;
  /** null when this deployment can't send reminders. */
  reminders: boolean | null;
};
type SessionContext = {
  session: Session | null;
  state: "idle" | "connecting";
  error: string | null;
  sandbox: boolean;
  /** Extra Pi permissions are only requested by the feature that needs them. */
  signIn: (extraScopes?: string[]) => Promise<void>;
  saveWallet: (address: string) => Promise<void>;
  stopReminders: () => Promise<void>;
  /** GET when body is omitted, POST otherwise. Throws an Error whose message can be shown. */
  api: <T>(path: string, body?: unknown) => Promise<T>;
};

/** Pi permission for in-app notifications. */
export const REMINDERS = "in_app_notifications";

const Context = createContext<SessionContext | null>(null);

async function request<T>(path: string, token: string | null, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new Error("No connection. Check your network and try again.");
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? `Request failed (${res.status})`), { status: res.status });
  return data as T;
}

export function SessionProvider({ sandbox, children }: { sandbox: boolean; children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [state, setState] = useState<"idle" | "connecting">("idle");
  const [error, setError] = useState<string | null>(null);
  const token = session?.token ?? null;

  const signIn = useCallback(async (extraScopes: string[] = []) => {
    setState("connecting");
    setError(null);
    try {
      const { accessToken, user, incomplete } = await authenticate(
        sandbox,
        ["username", "wallet_address", ...extraScopes],
      );
      const result = await request<{ token: string; user: Omit<Session, "token"> }>("/api/auth/pi", null, {
        accessToken,
        walletAddress: user.wallet_address,
        ...(extraScopes.includes(REMINDERS) && { reminders: true }),
      });
      // Pi refuses new payments while one is incomplete, so clear those first.
      for (const p of incomplete) {
        await request("/api/payments/incomplete", result.token, { paymentId: p.identifier }).catch(() => undefined);
      }
      setSession({ token: result.token, ...result.user });
    } catch (e) {
      setError(
        e instanceof NotInPiBrowser
          ? "Pi didn't respond. Open Kolo in Pi Browser to sign in."
          : e instanceof Error ? e.message : "Sign-in failed. Try again.",
      );
    } finally {
      setState("idle");
    }
  }, [sandbox]);

  const api = useCallback(
    async <T,>(path: string, body?: unknown) => {
      try {
        return await request<T>(path, token, body);
      } catch (e) {
        if ((e as { status?: number }).status === 401) setSession(null);
        throw e;
      }
    },
    [token],
  );

  const saveWallet = useCallback(
    async (walletAddress: string) => {
      const { wallet } = await api<{ wallet: string }>("/api/me", { walletAddress });
      setSession((s) => s && { ...s, wallet });
    },
    [api],
  );

  const stopReminders = useCallback(async () => {
    await api("/api/me", { reminders: false });
    setSession((s) => s && { ...s, reminders: false });
  }, [api]);

  const value = useMemo(
    () => ({ session, state, error, sandbox, signIn, saveWallet, stopReminders, api }),
    [session, state, error, sandbox, signIn, saveWallet, stopReminders, api],
  );
  return <Context value={value}>{children}</Context>;
}

export function useSession() {
  const value = use(Context);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
