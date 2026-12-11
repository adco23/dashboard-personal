"use server";

/* Acciones del servidor: cada cambio de la interfaz llega acá.
   Todas validan los datos con zod y filtran por el usuario de la sesión. */

import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { requireUserId } from "@/auth";
import { db } from "@/db";
import * as t from "@/db/schema";

/* ---------- Validación ---------- */
const id = z.uuid();
const curr = z.enum(["ARS", "USD"]);
const status = z.enum(["todo", "doing", "done"]);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const day = z.union([z.literal(""), z.iso.date()]);
const text = (max = 200) => z.string().trim().max(max);
const amount = z.number().min(0).max(1e15);

const AccountIn = z.object({
  id, type: z.enum(["bank", "wallet"]), entity: text().min(1), name: text(),
  currency: curr, balance: z.number().min(-1e15).max(1e15),
});
const CardIn = z.object({
  id, bank: text().min(1), name: text(), owedArs: amount, owedUsd: amount, limit: amount,
});
const PurchaseIn = z.object({
  id, desc: text().min(1), currency: curr, total: amount,
  cuotas: z.number().int().min(1).max(60), start: month,
});
const DebtIn = z.object({ id, concept: text().min(1), currency: curr, amount });
const CryptoIn = z.object({ id, symbol: text(20).min(1), platform: text(), qty: amount, price: amount });
const BudgetItemIn = z.object({
  id, concept: text().min(1), category: text(40), currency: curr, amount, due: day, paid: day,
});
const SalaryIn = z
  .object({
    id, month, employer: text(), currency: curr, gross: amount, net: amount, other: amount,
    hours: z.number().min(0).max(744),
    extras: z.array(z.object({ id, concept: text().min(1), amount })).max(50),
  })
  .refine((s) => s.net <= s.gross, "El neto no puede ser mayor que el bruto.")
  .refine((s) => s.other <= s.gross - s.net, "Los otros descuentos superan la diferencia entre bruto y neto.");
const WishIn = z.object({
  id, kind: z.enum(["buy", "wish"]), name: text().min(1), qty: z.number().int().min(1).max(60),
  price: amount, currency: curr, priority: z.enum(["high", "medium", "low"]), done: z.boolean(),
  link: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2000)]), note: text(500),
});
const TaskIn = z.object({ id, title: text(140).min(1), status, pomos: z.number().int().min(0) });
const SubIn = z.object({ id, title: text(140).min(1), status });
const SettingsIn = z
  .object({
    fx: z.number().positive().max(1e9).nullable(),
    currency: curr,
    weeklyHours: z.number().positive().max(80),
    pomoWork: z.number().int().min(1).max(180),
    pomoShort: z.number().int().min(1).max(60),
    pomoLong: z.number().int().min(1).max(90),
    pomoEvery: z.number().int().min(2).max(12),
    themeAccent: z.string().regex(/^#[0-9a-f]{6}$/i).nullable(),
    themeBg: z.string().regex(/^#[0-9a-f]{6}$/i).nullable(),
  })
  .partial();

/* ---------- Ayudas ---------- */
type Owned = typeof t.creditCards | typeof t.tasks | typeof t.salaries;

/** Falla si el registro existe y pertenece a otra persona. Devuelve si existe. */
async function owns(table: Owned, rowId: string, userId: string, mustExist = false) {
  const [row] = await db.select({ userId: table.userId }).from(table).where(eq(table.id, rowId));
  if (row && row.userId !== userId) throw new Error("No autorizado");
  if (!row && mustExist) throw new Error("No encontrado");
  return !!row;
}

async function budgetIdFor(userId: string, m: string) {
  await db.insert(t.budgets).values({ id: crypto.randomUUID(), userId, month: m })
    .onConflictDoNothing({ target: [t.budgets.userId, t.budgets.month] });
  const [b] = await db.select({ id: t.budgets.id }).from(t.budgets)
    .where(and(eq(t.budgets.userId, userId), eq(t.budgets.month, m)));
  return b.id;
}

/* ---------- Cuentas, tarjetas, deudas, cripto ---------- */
export async function saveAccount(input: unknown) {
  const userId = await requireUserId();
  const { id: rowId, ...v } = AccountIn.parse(input);
  await db.insert(t.bankAccounts).values({ id: rowId, userId, ...v })
    .onConflictDoUpdate({ target: t.bankAccounts.id, set: v, setWhere: eq(t.bankAccounts.userId, userId) });
}
export async function deleteAccount(rowId: string) {
  const userId = await requireUserId();
  await db.delete(t.bankAccounts).where(and(eq(t.bankAccounts.id, id.parse(rowId)), eq(t.bankAccounts.userId, userId)));
}

export async function saveCard(input: unknown) {
  const userId = await requireUserId();
  const { id: rowId, ...v } = CardIn.parse(input);
  await db.insert(t.creditCards).values({ id: rowId, userId, ...v })
    .onConflictDoUpdate({ target: t.creditCards.id, set: v, setWhere: eq(t.creditCards.userId, userId) });
}
export async function deleteCard(rowId: string) {
  const userId = await requireUserId();
  await db.delete(t.creditCards).where(and(eq(t.creditCards.id, id.parse(rowId)), eq(t.creditCards.userId, userId)));
}

export async function savePurchase(cardId: string, input: unknown) {
  const userId = await requireUserId();
  await owns(t.creditCards, id.parse(cardId), userId, true);
  const { id: rowId, ...v } = PurchaseIn.parse(input);
  await db.insert(t.cardPurchases).values({ id: rowId, userId, cardId, ...v })
    .onConflictDoUpdate({ target: t.cardPurchases.id, set: v, setWhere: eq(t.cardPurchases.userId, userId) });
}
export async function deletePurchase(rowId: string) {
  const userId = await requireUserId();
  await db.delete(t.cardPurchases).where(and(eq(t.cardPurchases.id, id.parse(rowId)), eq(t.cardPurchases.userId, userId)));
}

export async function saveDebt(input: unknown) {
  const userId = await requireUserId();
  const { id: rowId, ...v } = DebtIn.parse(input);
  await db.insert(t.debts).values({ id: rowId, userId, ...v })
    .onConflictDoUpdate({ target: t.debts.id, set: v, setWhere: eq(t.debts.userId, userId) });
}
export async function deleteDebt(rowId: string) {
  const userId = await requireUserId();
  await db.delete(t.debts).where(and(eq(t.debts.id, id.parse(rowId)), eq(t.debts.userId, userId)));
}

export async function saveCrypto(input: unknown) {
  const userId = await requireUserId();
  const { id: rowId, ...v } = CryptoIn.parse(input);
  v.symbol = v.symbol.toUpperCase();
  await db.insert(t.cryptoHoldings).values({ id: rowId, userId, ...v })
    .onConflictDoUpdate({ target: t.cryptoHoldings.id, set: v, setWhere: eq(t.cryptoHoldings.userId, userId) });
}
export async function deleteCrypto(rowId: string) {
  const userId = await requireUserId();
  await db.delete(t.cryptoHoldings).where(and(eq(t.cryptoHoldings.id, id.parse(rowId)), eq(t.cryptoHoldings.userId, userId)));
}

/* ---------- Presupuesto mensual ---------- */
/** Crea el presupuesto de un mes con los costos indicados (copiados del anterior). */
export async function createBudget(m: string, items: unknown) {
  const userId = await requireUserId();
  const target = month.parse(m);
  const list = z.array(BudgetItemIn).max(200).parse(items);
  const budgetId = await budgetIdFor(userId, target);
  if (list.length) {
    await db.insert(t.budgetItems).values(list.map((i) => ({
      ...i, userId, budgetId, due: i.due || null, paid: i.paid || null,
    })));
  }
}

export async function saveBudgetItem(m: string, input: unknown) {
  const userId = await requireUserId();
  const { id: rowId, ...v } = BudgetItemIn.parse(input);
  const budgetId = await budgetIdFor(userId, month.parse(m));
  const row = { ...v, due: v.due || null, paid: v.paid || null };
  await db.insert(t.budgetItems).values({ id: rowId, userId, budgetId, ...row })
    .onConflictDoUpdate({ target: t.budgetItems.id, set: row, setWhere: eq(t.budgetItems.userId, userId) });
}
export async function deleteBudgetItem(rowId: string) {
  const userId = await requireUserId();
  await db.delete(t.budgetItems).where(and(eq(t.budgetItems.id, id.parse(rowId)), eq(t.budgetItems.userId, userId)));
}

/* ---------- Sueldos ---------- */
export async function saveSalary(input: unknown) {
  const userId = await requireUserId();
  const { id: rowId, extras, ...v } = SalaryIn.parse(input);
  await owns(t.salaries, rowId, userId);
  const upsert = db.insert(t.salaries).values({ id: rowId, userId, ...v })
    .onConflictDoUpdate({ target: t.salaries.id, set: v, setWhere: eq(t.salaries.userId, userId) });
  const clear = db.delete(t.salaryExtras).where(and(eq(t.salaryExtras.salaryId, rowId), eq(t.salaryExtras.userId, userId)));
  if (extras.length) {
    await db.batch([upsert, clear, db.insert(t.salaryExtras).values(extras.map((x) => ({ ...x, userId, salaryId: rowId })))]);
  } else {
    await db.batch([upsert, clear]);
  }
}
export async function setSalaryHours(rowId: string, hours: number) {
  const userId = await requireUserId();
  const h = z.number().min(0).max(744).parse(hours);
  await db.update(t.salaries).set({ hours: h }).where(and(eq(t.salaries.id, id.parse(rowId)), eq(t.salaries.userId, userId)));
}
export async function deleteSalary(rowId: string) {
  const userId = await requireUserId();
  await db.delete(t.salaries).where(and(eq(t.salaries.id, id.parse(rowId)), eq(t.salaries.userId, userId)));
}

/* ---------- Compras y deseos ---------- */
export async function saveWish(input: unknown) {
  const userId = await requireUserId();
  const { id: rowId, ...v } = WishIn.parse(input);
  await db.insert(t.wishlistItems).values({ id: rowId, userId, ...v })
    .onConflictDoUpdate({ target: t.wishlistItems.id, set: v, setWhere: eq(t.wishlistItems.userId, userId) });
}
export async function setWishDone(rowId: string, done: boolean) {
  const userId = await requireUserId();
  await db.update(t.wishlistItems).set({ done: z.boolean().parse(done) })
    .where(and(eq(t.wishlistItems.id, id.parse(rowId)), eq(t.wishlistItems.userId, userId)));
}
export async function deleteWish(rowId: string) {
  const userId = await requireUserId();
  await db.delete(t.wishlistItems).where(and(eq(t.wishlistItems.id, id.parse(rowId)), eq(t.wishlistItems.userId, userId)));
}
export async function clearDoneWishes(kind: string) {
  const userId = await requireUserId();
  const k = z.enum(["buy", "wish"]).parse(kind);
  await db.delete(t.wishlistItems).where(and(
    eq(t.wishlistItems.userId, userId), eq(t.wishlistItems.kind, k), eq(t.wishlistItems.done, true),
  ));
}

/* ---------- Enfoque: tareas, subtareas y pomodoros ---------- */
export async function saveTask(input: unknown) {
  const userId = await requireUserId();
  const { id: rowId, ...v } = TaskIn.parse(input);
  await db.insert(t.tasks).values({ id: rowId, userId, ...v })
    .onConflictDoUpdate({ target: t.tasks.id, set: v, setWhere: eq(t.tasks.userId, userId) });
}
export async function deleteTask(rowId: string) {
  const userId = await requireUserId();
  await db.delete(t.tasks).where(and(eq(t.tasks.id, id.parse(rowId)), eq(t.tasks.userId, userId)));
}

export async function saveSubtask(taskId: string, input: unknown) {
  const userId = await requireUserId();
  await owns(t.tasks, id.parse(taskId), userId, true);
  const { id: rowId, ...v } = SubIn.parse(input);
  await db.insert(t.subtasks).values({ id: rowId, userId, taskId, ...v })
    .onConflictDoUpdate({ target: t.subtasks.id, set: v, setWhere: eq(t.subtasks.userId, userId) });
}
export async function deleteSubtask(rowId: string) {
  const userId = await requireUserId();
  await db.delete(t.subtasks).where(and(eq(t.subtasks.id, id.parse(rowId)), eq(t.subtasks.userId, userId)));
}

/** Suma un pomodoro al contador del día (fecha local de quien usa la app) y a la tarea elegida. */
export async function completePomodoro(taskId: string | null, today: string) {
  const userId = await requireUserId();
  const d = z.iso.date().parse(today);
  const s = t.userSettings;
  const bump = db.insert(s).values({ userId, pomoTodayDate: d, pomoTodayCount: 1 }).onConflictDoUpdate({
    target: s.userId,
    set: {
      pomoTodayCount: sql`case when ${s.pomoTodayDate} = ${d} then ${s.pomoTodayCount} + 1 else 1 end`,
      pomoTodayDate: d,
    },
  });
  if (taskId) {
    const task = db.update(t.tasks).set({ pomos: sql`${t.tasks.pomos} + 1` })
      .where(and(eq(t.tasks.id, id.parse(taskId)), eq(t.tasks.userId, userId)));
    await db.batch([bump, task]);
  } else {
    await bump;
  }
}

/* ---------- Preferencias ---------- */
export async function updateSettings(input: unknown) {
  const userId = await requireUserId();
  const v = SettingsIn.parse(input);
  if (!Object.keys(v).length) return;
  await db.insert(t.userSettings).values({ userId, ...v })
    .onConflictDoUpdate({ target: t.userSettings.userId, set: v });
}
