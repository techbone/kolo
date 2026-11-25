import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  piUid: text("pi_uid").notNull().unique(),
  username: text("username").notNull(),
  walletAddress: text("wallet_address"),
  createdAt: text("created_at").notNull().default(now),
});

/**
 * One row per Pi payment. The id IS the Pi payment identifier, so the same
 * payment can never be recorded twice.
 */
export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(),
    kind: text("kind", { enum: ["test", "contribution", "payout"] }).notNull(),
    direction: text("direction", { enum: ["u2a", "a2u"] }).notNull(),
    network: text("network", { enum: ["testnet", "mainnet"] }).notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    amountUnits: integer("amount_units").notNull(),
    status: text("status", { enum: ["approved", "completed", "cancelled", "failed"] }).notNull(),
    txid: text("txid"),
    rawJson: text("raw_json"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [index("payments_user_idx").on(t.userId)],
);

export type User = typeof users.$inferSelect;
export type Payment = typeof payments.$inferSelect;
