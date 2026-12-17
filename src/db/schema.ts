import {
  boolean,
  date,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";

/* =====================================================================
   Auth.js (tablas que pide @auth/drizzle-adapter)
   ===================================================================== */
export const users = pgTable("user", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
});

export const authAccounts = pgTable(
  "account",
  {
    userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);

export const sessions = pgTable("session", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verificationToken",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

/**
 * App Android vinculada a una cuenta. La fila nace con un código de un solo uso
 * (dura 2 minutos) que la app canjea por su token. Solo se guardan los hashes.
 */
export const mobileDevices = pgTable(
  "mobile_device",
  {
    id: uuid("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").unique(),
    challenge: text("code_challenge"),
    codeExpires: timestamp("code_expires", { mode: "date", withTimezone: true }),
    tokenHash: text("token_hash").unique(),
    lastUsedAt: timestamp("last_used_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("mobile_device_user_idx").on(t.userId)],
);

/* =====================================================================
   Dashboard
   ---------------------------------------------------------------------
   Todas las tablas llevan user_id: cada consulta filtra por el usuario
   de la sesión, así nadie puede leer ni tocar datos ajenos.
   Montos: numeric (exacto en la base) leído como number en JS.
   Meses: texto "AAAA-MM", igual que en el artefacto original.
   ===================================================================== */
const money = (name: string) => numeric(name, { precision: 18, scale: 2, mode: "number" });
const owner = () => text("user_id").notNull().references(() => users.id, { onDelete: "cascade" });
const created = () => timestamp("created_at", { mode: "date" }).notNull().defaultNow();

/** Preferencias y valores sueltos: cotización, moneda, jornada, pomodoro y tema. */
export const userSettings = pgTable("user_settings", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  fx: numeric("fx", { precision: 18, scale: 4, mode: "number" }),
  currency: text("currency").notNull().default("ARS"),
  weeklyHours: numeric("weekly_hours", { precision: 5, scale: 2, mode: "number" }).notNull().default(40),
  pomoWork: integer("pomo_work").notNull().default(25),
  pomoShort: integer("pomo_short").notNull().default(5),
  pomoLong: integer("pomo_long").notNull().default(15),
  pomoEvery: integer("pomo_every").notNull().default(4),
  pomoTodayDate: text("pomo_today_date").notNull().default(""),
  pomoTodayCount: integer("pomo_today_count").notNull().default(0),
  themeAccent: text("theme_accent"),
  themeBg: text("theme_bg"),
});

/** Cuentas bancarias y billeteras virtuales. */
export const bankAccounts = pgTable(
  "bank_account",
  {
    id: uuid("id").primaryKey(),
    userId: owner(),
    type: text("type").notNull().default("bank"), // bank | wallet
    entity: text("entity").notNull(),
    name: text("name").notNull().default(""),
    currency: text("currency").notNull().default("ARS"),
    balance: money("balance").notNull().default(0),
    createdAt: created(),
  },
  (t) => [index("bank_account_user_idx").on(t.userId)],
);

export const creditCards = pgTable(
  "credit_card",
  {
    id: uuid("id").primaryKey(),
    userId: owner(),
    bank: text("bank").notNull(),
    name: text("name").notNull().default(""),
    owedArs: money("owed_ars").notNull().default(0),
    owedUsd: money("owed_usd").notNull().default(0),
    limit: money("credit_limit").notNull().default(0),
    createdAt: created(),
  },
  (t) => [index("credit_card_user_idx").on(t.userId)],
);

/** Consumos de una tarjeta, en cuotas. La cuota 1 se paga en el mes "start". */
export const cardPurchases = pgTable(
  "card_purchase",
  {
    id: uuid("id").primaryKey(),
    userId: owner(),
    cardId: uuid("card_id").notNull().references(() => creditCards.id, { onDelete: "cascade" }),
    desc: text("description").notNull(),
    currency: text("currency").notNull().default("ARS"),
    total: money("total").notNull(),
    cuotas: integer("cuotas").notNull().default(1),
    start: text("start_month").notNull(),
    createdAt: created(),
  },
  (t) => [index("card_purchase_card_idx").on(t.cardId), index("card_purchase_user_idx").on(t.userId)],
);

export const debts = pgTable(
  "debt",
  {
    id: uuid("id").primaryKey(),
    userId: owner(),
    concept: text("concept").notNull(),
    currency: text("currency").notNull().default("ARS"),
    amount: money("amount").notNull(),
    createdAt: created(),
  },
  (t) => [index("debt_user_idx").on(t.userId)],
);

export const cryptoHoldings = pgTable(
  "crypto_holding",
  {
    id: uuid("id").primaryKey(),
    userId: owner(),
    symbol: text("symbol").notNull(),
    platform: text("platform").notNull().default(""),
    qty: numeric("qty", { precision: 30, scale: 10, mode: "number" }).notNull(),
    price: money("price_usd").notNull(),
    createdAt: created(),
  },
  (t) => [index("crypto_user_idx").on(t.userId)],
);

/** Un presupuesto por mes (puede existir vacío) y sus costos. */
export const budgets = pgTable(
  "budget",
  {
    id: uuid("id").primaryKey(),
    userId: owner(),
    month: text("month").notNull(),
    createdAt: created(),
  },
  (t) => [uniqueIndex("budget_user_month_uq").on(t.userId, t.month)],
);

export const budgetItems = pgTable(
  "budget_item",
  {
    id: uuid("id").primaryKey(),
    userId: owner(),
    budgetId: uuid("budget_id").notNull().references(() => budgets.id, { onDelete: "cascade" }),
    concept: text("concept").notNull(),
    category: text("category").notNull().default("Otros"),
    currency: text("currency").notNull().default("ARS"),
    amount: money("amount").notNull(),
    due: date("due_date", { mode: "string" }),
    paid: date("paid_date", { mode: "string" }),
    createdAt: created(),
  },
  (t) => [index("budget_item_budget_idx").on(t.budgetId), index("budget_item_user_idx").on(t.userId)],
);

export const salaries = pgTable(
  "salary",
  {
    id: uuid("id").primaryKey(),
    userId: owner(),
    month: text("month").notNull(),
    employer: text("employer").notNull().default(""),
    currency: text("currency").notNull().default("ARS"),
    gross: money("gross").notNull(),
    net: money("net").notNull(),
    other: money("other_discounts").notNull().default(0),
    hours: numeric("hours", { precision: 6, scale: 2, mode: "number" }).notNull().default(0),
    createdAt: created(),
  },
  (t) => [index("salary_user_idx").on(t.userId)],
);

/** Ingresos extra de un sueldo: horas extra, bonos, viáticos… */
export const salaryExtras = pgTable(
  "salary_extra",
  {
    id: uuid("id").primaryKey(),
    userId: owner(),
    salaryId: uuid("salary_id").notNull().references(() => salaries.id, { onDelete: "cascade" }),
    concept: text("concept").notNull(),
    amount: money("amount").notNull(),
  },
  (t) => [index("salary_extra_salary_idx").on(t.salaryId)],
);

/** Compras y deseos. */
export const wishlistItems = pgTable(
  "wishlist_item",
  {
    id: uuid("id").primaryKey(),
    userId: owner(),
    kind: text("kind").notNull().default("buy"), // buy | wish
    name: text("name").notNull(),
    qty: integer("qty").notNull().default(1),
    price: money("price").notNull().default(0),
    currency: text("currency").notNull().default("ARS"),
    priority: text("priority").notNull().default("medium"), // high | medium | low
    done: boolean("done").notNull().default(false),
    link: text("link").notNull().default(""),
    note: text("note").notNull().default(""),
    createdAt: created(),
  },
  (t) => [index("wishlist_user_idx").on(t.userId)],
);

/** Tareas del modo Enfoque y sus subtareas. */
export const tasks = pgTable(
  "task",
  {
    id: uuid("id").primaryKey(),
    userId: owner(),
    title: text("title").notNull(),
    status: text("status").notNull().default("todo"), // todo | doing | done
    pomos: integer("pomos").notNull().default(0),
    createdAt: created(),
  },
  (t) => [index("task_user_idx").on(t.userId)],
);

export const subtasks = pgTable(
  "subtask",
  {
    id: uuid("id").primaryKey(),
    userId: owner(),
    taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    status: text("status").notNull().default("todo"),
    createdAt: created(),
  },
  (t) => [index("subtask_task_idx").on(t.taskId)],
);
