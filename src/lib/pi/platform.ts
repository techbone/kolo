import "server-only";
import { env } from "@/lib/env";
import type { PaymentDTO, UserDTO } from "./types";

const BASE = "https://api.minepi.com/v2";

export class PiApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly path: string,
    public readonly body: string,
  ) {
    super(`Pi API ${status} on ${path}: ${body.slice(0, 300)}`);
  }
}

async function call<T>(path: string, init: RequestInit & { auth: string }): Promise<T> {
  const { auth, ...rest } = init;
  const res = await fetch(`${BASE}${path}`, {
    ...rest,
    headers: { Authorization: auth, "Content-Type": "application/json", ...rest.headers },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  if (!res.ok) throw new PiApiError(res.status, path, text);
  return (text ? JSON.parse(text) : null) as T;
}

const serverKey = () => {
  const key = env().PI_API_KEY;
  if (!key) throw new Error("PI_API_KEY is not set (Developer Portal → your app → API Key)");
  return `Key ${key}`;
};

/** Verify a user's access token. This, not the client, is the source of truth for identity. */
export function getMe(accessToken: string) {
  return call<UserDTO>("/me", { method: "GET", auth: `Bearer ${accessToken}` });
}

export function getPayment(paymentId: string) {
  return call<PaymentDTO>(`/payments/${encodeURIComponent(paymentId)}`, { method: "GET", auth: serverKey() });
}

export function approvePayment(paymentId: string) {
  return call<PaymentDTO>(`/payments/${encodeURIComponent(paymentId)}/approve`, {
    method: "POST",
    auth: serverKey(),
  });
}

export function completePayment(paymentId: string, txid: string) {
  return call<PaymentDTO>(`/payments/${encodeURIComponent(paymentId)}/complete`, {
    method: "POST",
    auth: serverKey(),
    body: JSON.stringify({ txid }),
  });
}

export function cancelPayment(paymentId: string) {
  return call<PaymentDTO>(`/payments/${encodeURIComponent(paymentId)}/cancel`, {
    method: "POST",
    auth: serverKey(),
  });
}

/** Server-side A2U payments still open for this app. Also a cheap "is the API key valid" probe. */
export function getIncompleteServerPayments() {
  return call<{ incomplete_server_payments: PaymentDTO[] }>("/payments/incomplete_server_payments", {
    method: "GET",
    auth: serverKey(),
  });
}

export type PiNotification = { title: string; body: string; user_uid: string; subroute: string };

/**
 * Send in-app notifications (at most 256 per request, Pi's limit). Returns the uids Pi delivered to:
 * people who haven't allowed notifications are left out of the response rather than reported as errors.
 */
export async function notify(notifications: PiNotification[]): Promise<string[]> {
  const res = await call<{ delivered_notifications?: { user_uid: string }[] }>("/in_app_notifications/notify", {
    method: "POST",
    auth: serverKey(),
    body: JSON.stringify({ notifications }),
  });
  return (res.delivered_notifications ?? []).map((n) => n.user_uid);
}
