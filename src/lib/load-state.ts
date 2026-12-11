import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import type { BudgetItem, Cur, Priority, State, Status } from "./types";

const cur = (v: string): Cur => (v === "USD" ? "USD" : "ARS");
const status = (v: string): Status => (v === "doing" || v === "done" ? v : "todo");
const priority = (v: string): Priority => (v === "high" || v === "low" ? v : "medium");

/** Lee todos los datos del usuario y los arma con la forma que usa la interfaz. */
export async function loadState(userId: string): Promise<State> {
  const [
    settings, accounts, cards, purchases, debts, crypto,
    budgets, budgetItems, salaries, extras, wishlist, tasks, subtasks,
  ] = await db.batch([
    db.select().from(t.userSettings).where(eq(t.userSettings.userId, userId)),
    db.select().from(t.bankAccounts).where(eq(t.bankAccounts.userId, userId)).orderBy(asc(t.bankAccounts.createdAt)),
    db.select().from(t.creditCards).where(eq(t.creditCards.userId, userId)).orderBy(asc(t.creditCards.createdAt)),
    db.select().from(t.cardPurchases).where(eq(t.cardPurchases.userId, userId)).orderBy(asc(t.cardPurchases.createdAt)),
    db.select().from(t.debts).where(eq(t.debts.userId, userId)).orderBy(asc(t.debts.createdAt)),
    db.select().from(t.cryptoHoldings).where(eq(t.cryptoHoldings.userId, userId)).orderBy(asc(t.cryptoHoldings.createdAt)),
    db.select().from(t.budgets).where(eq(t.budgets.userId, userId)),
    db.select().from(t.budgetItems).where(eq(t.budgetItems.userId, userId)).orderBy(asc(t.budgetItems.createdAt)),
    db.select().from(t.salaries).where(eq(t.salaries.userId, userId)).orderBy(asc(t.salaries.month)),
    db.select().from(t.salaryExtras).where(eq(t.salaryExtras.userId, userId)),
    db.select().from(t.wishlistItems).where(eq(t.wishlistItems.userId, userId)).orderBy(asc(t.wishlistItems.createdAt)),
    db.select().from(t.tasks).where(eq(t.tasks.userId, userId)).orderBy(asc(t.tasks.createdAt)),
    db.select().from(t.subtasks).where(eq(t.subtasks.userId, userId)).orderBy(asc(t.subtasks.createdAt)),
  ]);

  const s = settings[0];
  const monthOf = new Map(budgets.map((b) => [b.id, b.month]));
  const budgetMap: Record<string, BudgetItem[]> = {};
  for (const b of budgets) budgetMap[b.month] = [];
  for (const i of budgetItems) {
    const m = monthOf.get(i.budgetId);
    if (!m) continue;
    budgetMap[m].push({
      id: i.id, concept: i.concept, category: i.category, currency: cur(i.currency),
      amount: i.amount, due: i.due ?? "", paid: i.paid ?? "",
    });
  }

  return {
    fx: s?.fx ?? null,
    cur: cur(s?.currency ?? "ARS"),
    weeklyHours: s?.weeklyHours ?? 40,
    theme: { accent: s?.themeAccent ?? null, bg: s?.themeBg ?? null },
    accounts: accounts.map((a) => ({
      id: a.id, type: a.type === "wallet" ? "wallet" : "bank", entity: a.entity, name: a.name,
      currency: cur(a.currency), balance: a.balance,
    })),
    cards: cards.map((c) => ({
      id: c.id, bank: c.bank, name: c.name, owedArs: c.owedArs, owedUsd: c.owedUsd, limit: c.limit,
      purchases: purchases.filter((p) => p.cardId === c.id).map((p) => ({
        id: p.id, desc: p.desc, currency: cur(p.currency), total: p.total, cuotas: p.cuotas, start: p.start,
      })),
    })),
    debts: debts.map((d) => ({ id: d.id, concept: d.concept, currency: cur(d.currency), amount: d.amount })),
    crypto: crypto.map((c) => ({ id: c.id, symbol: c.symbol, platform: c.platform, qty: c.qty, price: c.price })),
    budgets: budgetMap,
    salaries: salaries.map((r) => ({
      id: r.id, month: r.month, employer: r.employer, currency: cur(r.currency),
      gross: r.gross, net: r.net, other: r.other, hours: r.hours,
      extras: extras.filter((x) => x.salaryId === r.id).map((x) => ({ id: x.id, concept: x.concept, amount: x.amount })),
    })),
    wishlist: wishlist.map((w) => ({
      id: w.id, kind: w.kind === "wish" ? "wish" : "buy", name: w.name, qty: w.qty, price: w.price,
      currency: cur(w.currency), priority: priority(w.priority), done: w.done, link: w.link, note: w.note,
    })),
    focus: {
      tasks: tasks.map((k) => ({
        id: k.id, title: k.title, status: status(k.status), pomos: k.pomos,
        subs: subtasks.filter((x) => x.taskId === k.id).map((x) => ({ id: x.id, title: x.title, status: status(x.status) })),
      })),
      cfg: { work: s?.pomoWork ?? 25, short: s?.pomoShort ?? 5, long: s?.pomoLong ?? 15, every: s?.pomoEvery ?? 4 },
      today: { date: s?.pomoTodayDate ?? "", count: s?.pomoTodayCount ?? 0 },
    },
  };
}
