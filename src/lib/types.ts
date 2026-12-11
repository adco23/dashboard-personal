/* Forma del estado que usa la interfaz. Es la misma del artefacto original,
   pero ahora se arma a partir de tablas normalizadas en Postgres. */

export type Cur = "ARS" | "USD";
export type Status = "todo" | "doing" | "done";
export type Priority = "high" | "medium" | "low";

export interface Account {
  id: string;
  type: "bank" | "wallet";
  entity: string;
  name: string;
  currency: Cur;
  balance: number;
}

export interface Purchase {
  id: string;
  desc: string;
  currency: Cur;
  total: number;
  cuotas: number;
  start: string; // AAAA-MM
}

export interface Card {
  id: string;
  bank: string;
  name: string;
  owedArs: number;
  owedUsd: number;
  limit: number;
  purchases: Purchase[];
}

export interface Debt {
  id: string;
  concept: string;
  currency: Cur;
  amount: number;
}

export interface Crypto {
  id: string;
  symbol: string;
  platform: string;
  qty: number;
  price: number;
}

export interface BudgetItem {
  id: string;
  concept: string;
  category: string;
  currency: Cur;
  amount: number;
  due: string; // AAAA-MM-DD o ""
  paid: string; // AAAA-MM-DD o ""
}

export interface SalaryExtra {
  id: string;
  concept: string;
  amount: number;
}

export interface Salary {
  id: string;
  month: string;
  employer: string;
  currency: Cur;
  gross: number;
  net: number;
  other: number;
  hours: number;
  extras: SalaryExtra[];
}

export interface WishItem {
  id: string;
  kind: "buy" | "wish";
  name: string;
  qty: number;
  price: number;
  currency: Cur;
  priority: Priority;
  done: boolean;
  link: string;
  note: string;
}

export interface Subtask {
  id: string;
  title: string;
  status: Status;
}

export interface Task {
  id: string;
  title: string;
  status: Status;
  pomos: number;
  subs: Subtask[];
}

export interface PomoCfg {
  work: number;
  short: number;
  long: number;
  every: number;
}

export interface Theme {
  accent: string | null;
  bg: string | null;
}

export interface State {
  accounts: Account[];
  cards: Card[];
  debts: Debt[];
  crypto: Crypto[];
  budgets: Record<string, BudgetItem[]>;
  salaries: Salary[];
  weeklyHours: number;
  wishlist: WishItem[];
  focus: { tasks: Task[]; cfg: PomoCfg; today: { date: string; count: number } };
  fx: number | null;
  cur: Cur;
  theme: Theme;
}

export interface SessionUser {
  name: string;
  email: string;
  image: string | null;
}
