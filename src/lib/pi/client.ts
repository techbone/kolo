/**
 * Browser-side wrapper around the Pi SDK (window.Pi, loaded from sdk.minepi.com).
 * Only import from client components.
 */
import type { PaymentDTO } from "./types";

type AuthResult = { accessToken: string; user: { uid: string; username?: string; wallet_address?: string } };

type PaymentCallbacks = {
  onReadyForServerApproval: (paymentId: string) => void;
  onReadyForServerCompletion: (paymentId: string, txid: string) => void;
  onCancel: (paymentId: string) => void;
  onError: (error: Error, payment?: PaymentDTO) => void;
};

type PiSDK = {
  init(config: { version: string; sandbox?: boolean }): Promise<void> | void;
  authenticate(scopes: string[], onIncompletePaymentFound: (payment: PaymentDTO) => void): Promise<AuthResult>;
  createPayment(
    data: { amount: number; memo: string; metadata: Record<string, unknown> },
    callbacks: PaymentCallbacks,
  ): void;
  openShareDialog?(title: string, message: string): void;
};

declare global {
  interface Window {
    Pi?: PiSDK;
  }
}

export class NotInPiBrowser extends Error {
  constructor() {
    super("Pi SDK did not respond. Open Kolo in Pi Browser or the Pi sandbox.");
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new NotInPiBrowser()), ms);
    promise.then(
      (value) => (clearTimeout(timer), resolve(value)),
      (error) => (clearTimeout(timer), reject(error)),
    );
  });
}

async function waitForSdk(ms = 8000): Promise<PiSDK> {
  const started = Date.now();
  while (!window.Pi) {
    if (Date.now() - started > ms) throw new NotInPiBrowser();
    await new Promise((r) => setTimeout(r, 100));
  }
  return window.Pi;
}

let ready: Promise<PiSDK> | null = null;

export function initPi(sandbox: boolean): Promise<PiSDK> {
  ready ??= waitForSdk().then(async (Pi) => {
    await Pi.init({ version: "2.0", sandbox });
    return Pi;
  });
  return ready;
}

/**
 * Pi.authenticate never resolves outside Pi Browser / sandbox, so it is bounded.
 * Incomplete payments surfaced here are returned for the caller to resolve once it has a session.
 */
export async function authenticate(sandbox: boolean, scopes: string[]) {
  const Pi = await initPi(sandbox);
  const incomplete: PaymentDTO[] = [];
  const auth = await withTimeout(
    Pi.authenticate(scopes, (payment) => incomplete.push(payment)),
    30_000,
  );
  return { ...auth, incomplete };
}

export type PayStep = "approve" | "sign" | "confirm" | "verified";

export type ServerPaymentApi<T> = {
  approve(paymentId: string): Promise<void>;
  complete(paymentId: string, txid: string): Promise<T>;
};

/**
 * Runs the U2A flow: Pi asks us to approve → user signs in Pi Wallet → we complete.
 * `onStep` reports named stages so the UI can show progress instead of one spinner.
 */
export async function pay<T>(
  sandbox: boolean,
  data: { amount: number; memo: string; metadata: Record<string, unknown> },
  server: ServerPaymentApi<T>,
  onStep: (step: PayStep) => void,
): Promise<T> {
  const Pi = await initPi(sandbox);
  return new Promise<T>((resolve, reject) => {
    onStep("approve");
    Pi.createPayment(data, {
      onReadyForServerApproval: (paymentId) => {
        server.approve(paymentId).then(() => onStep("sign"), reject);
      },
      onReadyForServerCompletion: (paymentId, txid) => {
        onStep("confirm");
        server.complete(paymentId, txid).then((result) => {
          onStep("verified");
          resolve(result);
        }, reject);
      },
      onCancel: () => reject(new Error("Payment cancelled")),
      onError: (error) => reject(error),
    });
  });
}

export async function share(sandbox: boolean, title: string, message: string): Promise<boolean> {
  const Pi = await initPi(sandbox);
  if (!Pi.openShareDialog) return false;
  Pi.openShareDialog(title, message);
  return true;
}
