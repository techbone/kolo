import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  piUid: text("pi_uid").notNull().unique(),
  username: text("username").notNull(),
  /** Supplied by the Pi SDK with consent. Unique, and locked once the user is in a running circle. */
  walletAddress: text("wallet_address").unique(),
  /** Opted in to payment reminders through Pi's in-app notifications. */
  reminders: integer("reminders", { mode: "boolean" }).notNull().default(false),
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

export const circles = sqliteTable("circles", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  inviteCode: text("invite_code").notNull().unique(),
  organiserId: text("organiser_id")
    .notNull()
    .references(() => users.id),
  amountUnits: integer("amount_units").notNull(),
  cadence: text("cadence", { enum: ["daily", "weekly", "monthly"] }).notNull(),
  /** Maximum members while forming; the actual member count once started. */
  size: integer("size").notNull(),
  status: text("status", { enum: ["forming", "active"] }).notNull().default("forming"),
  network: text("network", { enum: ["testnet", "mainnet"] }).notNull(),
  startsAt: text("starts_at"),
  /** The finished circle this one continues. Unique, so a circle is only continued once. */
  previousId: text("previous_id").unique(),
  createdAt: text("created_at").notNull().default(now),
});

export const memberships = sqliteTable(
  "memberships",
  {
    id: text("id").primaryKey(),
    circleId: text("circle_id")
      .notNull()
      .references(() => circles.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    /** Turn to collect, 1..size. Null until the circle starts. */
    slot: integer("slot"),
    joinedAt: text("joined_at").notNull().default(now),
  },
  (t) => [
    uniqueIndex("memberships_circle_user").on(t.circleId, t.userId),
    uniqueIndex("memberships_circle_slot").on(t.circleId, t.slot),
    index("memberships_user_idx").on(t.userId),
  ],
);

/** A member-to-member transfer Kolo found on the Pi blockchain. Rows exist only for verified transfers. */
export const contributions = sqliteTable(
  "contributions",
  {
    id: text("id").primaryKey(),
    circleId: text("circle_id")
      .notNull()
      .references(() => circles.id),
    round: integer("round").notNull(),
    payerId: text("payer_id")
      .notNull()
      .references(() => users.id),
    recipientId: text("recipient_id")
      .notNull()
      .references(() => users.id),
    amountUnits: integer("amount_units").notNull(),
    /** Horizon operation id. Unique, so one transfer can never settle two dues. */
    chainOpId: text("chain_op_id").notNull().unique(),
    txid: text("txid").notNull(),
    paidAt: text("paid_at").notNull(),
  },
  (t) => [uniqueIndex("contributions_circle_round_payer").on(t.circleId, t.round, t.payerId)],
);

/** One reminder per person per UTC day, however many times the daily job runs. */
export const reminderLog = sqliteTable(
  "reminder_log",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    day: text("day").notNull(),
  },
  (t) => [uniqueIndex("reminder_log_user_day").on(t.userId, t.day)],
);

export type Circle = typeof circles.$inferSelect;
export type User = typeof users.$inferSelect;
export type Payment = typeof payments.$inferSelect;
