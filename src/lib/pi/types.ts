/** Shapes returned by the Pi Platform API (api.minepi.com/v2). */

export type PiNetworkName = "Pi Network" | "Pi Testnet";

export type PaymentDTO = {
  identifier: string;
  user_uid: string;
  amount: number;
  memo: string;
  metadata: Record<string, unknown>;
  from_address: string;
  to_address: string;
  direction: "user_to_app" | "app_to_user";
  created_at: string;
  network: PiNetworkName;
  status: {
    developer_approved: boolean;
    transaction_verified: boolean;
    developer_completed: boolean;
    cancelled: boolean;
    user_cancelled: boolean;
  };
  transaction: null | {
    txid: string;
    verified: boolean;
    _link: string;
  };
};

export type UserDTO = {
  uid: string;
  username?: string;
  /** Not in the public docs; used in preference to the client value if Pi returns it. */
  wallet_address?: string;
  credentials?: {
    scopes: string[];
    valid_until: { timestamp: number; iso8601: string };
  };
};

export type AppNetwork = "testnet" | "mainnet";

export const NETWORK_NAME: Record<AppNetwork, PiNetworkName> = {
  testnet: "Pi Testnet",
  mainnet: "Pi Network",
};
