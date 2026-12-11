/* Cálculos y formatos puros, portados tal cual del artefacto original. */
import type { BudgetItem, Cur, Purchase, Salary, State, WishItem } from "./types";

export const fmtMoney = {
  ARS: new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }),
  USD: new Intl.NumberFormat("es-AR", { style: "currency", currency: "USD" }),
};
export const fmtQty = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 8 });
export const pctFmt = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
export const hoursFmt = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
export const compact = new Intl.NumberFormat("es-AR", { notation: "compact", maximumFractionDigits: 1 });
const monthFmt = new Intl.DateTimeFormat("es-AR", { month: "short", year: "2-digit" });
const monthFmtLong = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric" });
const dateFmt = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short" });

export const money = (cur: Cur, v: number) => fmtMoney[cur].format(v === 0 ? 0 : v);
export const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const str = (v: unknown) => (v == null ? "" : String(v));
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const uid = () => crypto.randomUUID();

export type Bucket = { ars: number; usd: number };

/* ---------- Meses ---------- */
export const nowIdx = () => { const d = new Date(); return d.getFullYear() * 12 + d.getMonth(); };
export const monthIdx = (s: string): number | null => {
  const m = /^(\d{4})-(\d{2})$/.exec(str(s));
  return m ? Number(m[1]) * 12 + Number(m[2]) - 1 : null;
};
export const idxKey = (i: number) => Math.floor(i / 12) + "-" + String((i % 12) + 1).padStart(2, "0");
export const ym = (offset: number) => idxKey(nowIdx() + offset);
export const monthLabel = (i: number) => monthFmt.format(new Date(Math.floor(i / 12), i % 12, 1));
export const keyLabel = (k: string) => {
  const i = monthIdx(k);
  return i == null ? k : monthFmtLong.format(new Date(Math.floor(i / 12), i % 12, 1));
};
export const localDay = () => {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};

export function parseDate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(s));
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]) - 1, d = Number(m[3]);
  const dt = new Date(y, mo, d);
  return dt.getFullYear() === y && dt.getMonth() === mo && dt.getDate() === d ? dt : null;
}
export const isDateStr = (s: string) => parseDate(s) !== null;
export const dayLabel = (dt: Date) => dateFmt.format(dt).replace(".", "");

/* ---------- Finanzas ---------- */
export function totals(state: State) {
  const t = { accArs: 0, accUsd: 0, cryptoUsd: 0, cardArs: 0, cardUsd: 0, debtArs: 0, debtUsd: 0 };
  for (const a of state.accounts) { if (a.currency === "USD") t.accUsd += n(a.balance); else t.accArs += n(a.balance); }
  for (const c of state.cards) { t.cardArs += n(c.owedArs); t.cardUsd += n(c.owedUsd); }
  for (const d of state.debts) { if (d.currency === "USD") t.debtUsd += n(d.amount); else t.debtArs += n(d.amount); }
  for (const c of state.crypto) t.cryptoUsd += n(c.qty) * n(c.price);
  const assets = { ars: t.accArs, usd: t.accUsd + t.cryptoUsd };
  const liab = { ars: t.cardArs + t.debtArs, usd: t.cardUsd + t.debtUsd };
  return { ...t, assets, liab, net: { ars: assets.ars - liab.ars, usd: assets.usd - liab.usd } };
}
export type Totals = ReturnType<typeof totals>;

/** Convierte {ars, usd} a la moneda pedida. Devuelve null si falta la cotización. */
export function conv(b: Bucket, cur: Cur, fx: number | null): number | null {
  if (cur === "ARS") {
    if (b.usd === 0) return b.ars;
    if (!fx) return null;
    return b.ars + b.usd * fx;
  }
  if (b.ars === 0) return b.usd;
  if (!fx) return null;
  return b.usd + b.ars / fx;
}

export const bucketText = (b: Bucket) => money("ARS", b.ars) + " + " + money("USD", b.usd);
export function nz(b: Bucket) {
  const parts: string[] = [];
  if (b.ars !== 0) parts.push(money("ARS", b.ars));
  if (b.usd !== 0) parts.push(money("USD", b.usd));
  return parts.length ? parts.join(" + ") : money("ARS", 0);
}

/** La cuota 1 se paga en el mes "start"; cada cuota siguiente, un mes después. */
export function purchaseInfo(p: Purchase, now: number) {
  const cuotas = Math.max(1, Math.floor(n(p.cuotas)) || 1);
  const start = monthIdx(p.start);
  const s = start == null ? now : start;
  const total = n(p.total);
  const each = total / cuotas;
  const paidBefore = Math.min(cuotas, Math.max(0, now - s));
  const remaining = cuotas - paidBefore;
  let status: "active" | "future" | "done" = "active";
  let current: number | null = null;
  if (now < s) status = "future";
  else if (now >= s + cuotas) status = "done";
  else current = now - s + 1;
  return {
    cuotas, s, total, each, paidBefore, remaining, status, current,
    cur: (p.currency === "USD" ? "USD" : "ARS") as Cur,
    pending: remaining * each,
  };
}
export type PurchaseInfo = ReturnType<typeof purchaseInfo>;

/** Estado de un costo del presupuesto según su fecha de pago y de vencimiento. */
export function budgetStatus(b: BudgetItem): { cls: string; text: string } | null {
  const paid = parseDate(b.paid), due = parseDate(b.due);
  if (paid) return { cls: "ok", text: "Pagado el " + dayLabel(paid) };
  if (!due) return null;
  const t = new Date();
  const days = Math.round((due.getTime() - new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()) / 86400000);
  if (days < 0) return { cls: "bad", text: "Vencido el " + dayLabel(due) };
  if (days === 0) return { cls: "warn", text: "Vence hoy" };
  if (days === 1) return { cls: "warn", text: "Vence mañana" };
  if (days <= 5) return { cls: "warn", text: "Vence en " + days + " días" };
  return { cls: "", text: "Vence el " + dayLabel(due) };
}

/* ---------- Sueldo ---------- */
/** Bruto − neto = descuentos. "Otros" son los que no son retenciones de ley.
    Horas del mes: las cargadas o, si no hay, jornada semanal × 52 / 12. */
export function salaryCalc(r: Salary, weeklyHours: number) {
  const gross = n(r.gross), net = n(r.net), other = n(r.other);
  const hours = n(r.hours) > 0 ? n(r.hours) : weeklyHours * 52 / 12;
  return {
    gross, net, other, hours,
    disc: Math.max(0, gross - net),
    law: Math.max(0, gross - net - other),
    hNet: hours > 0 ? net / hours : 0,
    hGross: hours > 0 ? gross / hours : 0,
    cur: (r.currency === "USD" ? "USD" : "ARS") as Cur,
  };
}
export const sortedSalaries = (list: Salary[]) =>
  list.filter((r) => monthIdx(r.month) != null).sort((a, b) => str(a.month).localeCompare(str(b.month)));
export const extrasTotal = (r: Salary) => r.extras.reduce((s, x) => s + n(x.amount), 0);

/* ---------- Compras y deseos ---------- */
export function wishCalc(w: WishItem) {
  const qty = Math.max(1, Math.floor(n(w.qty)) || 1);
  const unit = n(w.price);
  return { qty, unit, total: qty * unit, cur: (w.currency === "USD" ? "USD" : "ARS") as Cur };
}
export function safeLink(s: string) {
  if (!/^https?:\/\/\S+$/i.test(str(s))) return null;
  try {
    const u = new URL(s);
    return { href: u.href, host: u.hostname.replace(/^www\./, "") };
  } catch { return null; }
}

/* ---------- Tema ---------- */
const hexToRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
function rgbToHsl([r, g, b]: [number, number, number]): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  let h = 0, sat = 0;
  if (d) {
    sat = d / (1 - Math.abs(2 * l - 1));
    h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return [h, sat * 100, l * 100];
}
const lum = ([r, g, b]: number[]) => {
  const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const hsl = (h: number, s: number, l: number, a?: number) =>
  "hsl(" + Math.round(((h % 360) + 360) % 360) + " " + Math.round(s) + "% " + Math.round(l) + "%" + (a == null ? "" : " / " + a) + ")";
const hslToRgb = (h: number, s: number, l: number) => {
  s /= 100; l /= 100;
  const k = (x: number) => (x + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (x: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(x) - 3, Math.min(9 - k(x), 1)))));
  return [f(0), f(8), f(4)];
};

/** Aplica el color principal y el de fondo como variables CSS en <html>. */
export function applyTheme(theme: { accent: string | null; bg: string | null }) {
  const st = document.documentElement.style;
  const ACC = ["--accent", "--accent-contrast", "--accent-soft", "--accent-dark", "--accent-rgb", "--accent2-rgb"];
  const BG = ["--bg", "--bg-a", "--bg-b", "--orb1", "--orb2", "--orb3", "--orb4"];
  if (theme.accent) {
    const rgb = hexToRgb(theme.accent), [h, sat, l] = rgbToHsl(rgb);
    st.setProperty("--accent", theme.accent);
    st.setProperty("--accent-contrast", lum(rgb) > 0.5 ? "#1f2430" : "#ffffff");
    st.setProperty("--accent-soft", hsl(h, Math.min(sat, 85), 94));
    st.setProperty("--accent-dark", hsl(h, Math.min(sat, 80), Math.min(l, 34)));
    st.setProperty("--accent-rgb", rgb.join(", "));
    st.setProperty("--accent2-rgb", hslToRgb(h + 30, Math.max(sat, 55), Math.min(Math.max(l, 45), 60)).join(", "));
  } else ACC.forEach((v) => st.removeProperty(v));
  if (theme.bg) {
    const [h, sat0] = rgbToHsl(hexToRgb(theme.bg)), sat = Math.min(Math.max(sat0, 45), 90);
    st.setProperty("--bg", hsl(h, sat, 92));
    st.setProperty("--bg-a", hsl(h, Math.min(sat, 70), 96));
    st.setProperty("--bg-b", hsl(h, Math.min(sat, 70), 90));
    st.setProperty("--orb1", hsl(h, 90, 70, 0.55));
    st.setProperty("--orb2", hsl(h + 40, 85, 74, 0.45));
    st.setProperty("--orb3", hsl(h - 40, 80, 68, 0.42));
    st.setProperty("--orb4", hsl(h + 180, 85, 78, 0.38));
  } else BG.forEach((v) => st.removeProperty(v));
}
