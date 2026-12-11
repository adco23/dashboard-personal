"use client";

/* Formulario genérico para agregar o editar (portado de SCHEMAS del artefacto).
   Al guardar actualiza la pantalla y llama a la acción del servidor que corresponde. */

import { useEffect, useRef, useState } from "react";
import * as act from "@/app/actions";
import { isDateStr, n, sortedSalaries, str, uid, ym } from "@/lib/calc";
import type { State } from "@/lib/types";
import { type FormKind, useDash } from "./store";

type Opt = [string, string];
interface Field {
  k: string;
  label: string;
  type: "text" | "number" | "select" | "month" | "date" | "url";
  req?: boolean;
  opt?: boolean;
  int?: boolean;
  neg?: boolean;
  list?: string;
  ph?: string;
  hint?: string;
  options?: Opt[];
  def?: string | number | ((s: State, ctx: { listTab: string }) => unknown);
}

const CURRENCIES: Opt[] = [["ARS", "Pesos (ARS)"], ["USD", "Dólares (USD)"]];
export const PRIORITIES: Opt[] = [["high", "Alta"], ["medium", "Media"], ["low", "Baja"]];
const BUDGET_CATEGORIES: Opt[] = ["Vivienda", "Servicios", "Alimentos", "Transporte", "Salud", "Educación", "Suscripciones", "Ocio", "Otros"]
  .map((c) => [c, c]);

const SCHEMAS: Record<FormKind, { title: string; fields: Field[] }> = {
  account: {
    title: "cuenta o billetera",
    fields: [
      { k: "type", label: "Tipo", type: "select", options: [["bank", "Banco"], ["wallet", "Billetera virtual"]] },
      { k: "entity", label: "Banco o billetera", type: "text", req: true, list: "entities", ph: "Galicia, Mercado Pago…" },
      { k: "name", label: "Nombre de la cuenta (opcional)", type: "text", ph: "Caja de ahorro" },
      { k: "currency", label: "Moneda", type: "select", options: CURRENCIES },
      { k: "balance", label: "Saldo", type: "number", req: true, neg: true },
    ],
  },
  card: {
    title: "tarjeta de crédito",
    fields: [
      { k: "bank", label: "Banco emisor", type: "text", req: true, list: "entities", ph: "Santander" },
      { k: "name", label: "Tarjeta (opcional)", type: "text", ph: "Visa, Mastercard…" },
      { k: "owedArs", label: "Saldo a pagar en pesos", type: "number", req: true },
      { k: "owedUsd", label: "Saldo a pagar en dólares (opcional)", type: "number", opt: true },
      { k: "limit", label: "Límite en pesos (opcional)", type: "number", opt: true },
    ],
  },
  debt: {
    title: "deuda",
    fields: [
      { k: "concept", label: "Concepto o acreedor", type: "text", req: true, ph: "Préstamo personal" },
      { k: "currency", label: "Moneda", type: "select", options: CURRENCIES },
      { k: "amount", label: "Monto pendiente", type: "number", req: true },
    ],
  },
  purchase: {
    title: "consumo",
    fields: [
      { k: "desc", label: "Descripción", type: "text", req: true, ph: "Heladera, notebook, pasajes…" },
      { k: "currency", label: "Moneda", type: "select", options: CURRENCIES },
      { k: "total", label: "Monto total de la compra", type: "number", req: true },
      { k: "cuotas", label: "Cantidad de cuotas (1 si es un solo pago)", type: "number", req: true, int: true, def: 1 },
      { k: "start", label: "Mes de la primera cuota", type: "month", req: true, ph: "AAAA-MM", def: () => ym(0) },
    ],
  },
  listItem: {
    title: "artículo",
    fields: [
      { k: "name", label: "Nombre", type: "text", req: true, ph: "Leche, auriculares, mochila…" },
      { k: "kind", label: "Lista", type: "select", options: [["buy", "Compras"], ["wish", "Deseos"]], def: (_s, c) => c.listTab },
      { k: "qty", label: "Cantidad", type: "number", req: true, int: true, def: 1 },
      { k: "price", label: "Precio estimado por unidad (opcional)", type: "number", opt: true },
      { k: "currency", label: "Moneda", type: "select", options: CURRENCIES },
      { k: "priority", label: "Prioridad", type: "select", options: PRIORITIES, def: "medium" },
      { k: "link", label: "Enlace (opcional)", type: "url", ph: "https://…" },
      { k: "note", label: "Nota (opcional)", type: "text", ph: "Marca, talle, color…" },
    ],
  },
  salary: {
    title: "sueldo",
    fields: [
      { k: "month", label: "Mes", type: "month", req: true, ph: "AAAA-MM", def: () => ym(0) },
      { k: "employer", label: "Empleador o trabajo", type: "text", list: "employers", ph: "Nombre de la empresa o del trabajo",
        def: (s) => { const last = sortedSalaries(s.salaries).pop(); return last ? str(last.employer) : ""; } },
      { k: "currency", label: "Moneda", type: "select", options: CURRENCIES },
      { k: "gross", label: "Sueldo bruto", type: "number", req: true },
      { k: "net", label: "Sueldo neto", type: "number", req: true, hint: "Lo que cobras después de todos los descuentos." },
      { k: "other", label: "Otros descuentos (opcional)", type: "number", opt: true,
        hint: "La parte de esos descuentos que no es retención de ley: obra social adicional, sindicato, préstamos…" },
    ],
  },
  budget: {
    title: "costo mensual",
    fields: [
      { k: "concept", label: "Concepto", type: "text", req: true, ph: "Alquiler, internet, gimnasio…" },
      { k: "category", label: "Categoría", type: "select", options: BUDGET_CATEGORIES },
      { k: "currency", label: "Moneda", type: "select", options: CURRENCIES },
      { k: "amount", label: "Monto por mes", type: "number", req: true },
      { k: "due", label: "Fecha de vencimiento (opcional)", type: "date" },
      { k: "paid", label: "Fecha de pago (opcional)", type: "date" },
    ],
  },
  crypto: {
    title: "criptomoneda",
    fields: [
      { k: "symbol", label: "Símbolo", type: "text", req: true, ph: "BTC" },
      { k: "platform", label: "Plataforma o billetera (opcional)", type: "text", list: "entities", ph: "Binance" },
      { k: "qty", label: "Cantidad", type: "number", req: true },
      { k: "price", label: "Precio por unidad en USD", type: "number", req: true },
    ],
  },
};

type Row = Record<string, unknown> & { id: string };

/** Busca el registro que se edita dentro del estado. */
function findItem(s: State, kind: FormKind, id: string | undefined, parentId: string | undefined, month: string | null): Row | null {
  if (!id) return null;
  const pick = (list: Row[]) => list.find((x) => x.id === id) ?? null;
  switch (kind) {
    case "account": return pick(s.accounts as unknown as Row[]);
    case "card": return pick(s.cards as unknown as Row[]);
    case "debt": return pick(s.debts as unknown as Row[]);
    case "crypto": return pick(s.crypto as unknown as Row[]);
    case "salary": return pick(s.salaries as unknown as Row[]);
    case "listItem": return pick(s.wishlist as unknown as Row[]);
    case "purchase": return pick((s.cards.find((c) => c.id === parentId)?.purchases ?? []) as unknown as Row[]);
    case "budget": return pick(((month && s.budgets[month]) || []) as unknown as Row[]);
  }
}

function upsertIn<T extends { id: string }>(list: T[], row: T) {
  const i = list.findIndex((x) => x.id === row.id);
  if (i >= 0) list[i] = { ...list[i], ...row }; else list.push(row);
}

export function FormModal() {
  const dash = useDash();
  const { state, form, closeForm, mutate, save, budgetSel, setBudgetSel, setBudgetNote, listTab, setListTab } = dash;
  const [error, setError] = useState("");
  const [armed, setArmed] = useState(false);
  const [extras, setExtras] = useState<{ concept: string; amount: string }[]>([]);
  const formRef = useRef<HTMLFormElement>(null);

  const kind = form?.kind;
  const item = form ? findItem(state, form.kind, form.id, form.parentId, budgetSel || ym(0)) : null;

  useEffect(() => {
    if (!form) return;
    setError("");
    setArmed(false);
    const it = findItem(state, form.kind, form.id, form.parentId, budgetSel || ym(0));
    setExtras(form.kind === "salary" && it
      ? (it.extras as { concept: string; amount: number }[]).map((x) => ({ concept: str(x.concept), amount: String(x.amount) }))
      : []);
    const first = formRef.current?.querySelector<HTMLElement>("input, select");
    first?.focus();
    // Solo al abrir el formulario.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form]);

  if (!form || !kind) return null;
  const schema = SCHEMAS[kind];

  const close = () => {
    const back = form.returnFocus;
    closeForm();
    if (back && document.contains(back)) back.focus();
  };

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!form) return;
    const fd = new FormData(e.currentTarget);
    const values: Record<string, unknown> = {};
    for (const f of schema.fields) {
      const raw = String(fd.get(f.k) ?? "").trim();
      if (f.type === "number") {
        if (raw === "") {
          if (f.req) return setError('Completa "' + f.label + '".');
          values[f.k] = 0;
          continue;
        }
        const v = Number(raw);
        if (!Number.isFinite(v)) return setError('"' + f.label + '" debe ser un número.');
        if (f.int && (!Number.isInteger(v) || v < 1 || v > 60)) return setError('"' + f.label + '" debe ser un número entero entre 1 y 60.');
        if (!f.neg && v < 0) return setError('"' + f.label + '" no puede ser negativo.');
        values[f.k] = v;
      } else if (f.type === "url") {
        if (raw !== "" && !/^https?:\/\/\S+$/i.test(raw)) return setError('"' + f.label + '" debe empezar con http:// o https://.');
        values[f.k] = raw;
      } else if (f.type === "date") {
        if (raw !== "" && !isDateStr(raw)) return setError('"' + f.label + '" no es una fecha válida.');
        values[f.k] = raw;
      } else if (f.type === "month") {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) return setError('"' + f.label + '" debe tener el formato AAAA-MM, por ejemplo ' + ym(0) + ".");
        values[f.k] = raw;
      } else if (f.type === "text") {
        if (f.req && !raw) return setError('Completa "' + f.label + '".');
        values[f.k] = f.k === "symbol" ? raw.toUpperCase() : raw;
      } else {
        values[f.k] = String(fd.get(f.k) ?? "");
      }
    }

    if (kind === "salary") {
      const out: { id: string; concept: string; amount: number }[] = [];
      for (const [i, x] of extras.entries()) {
        const concept = x.concept.trim(), raw = x.amount.trim();
        if (!concept && !raw) continue;
        if (!concept) return setError("Completa el concepto del extra " + (i + 1) + ".");
        const amount = Number(raw);
        if (raw === "" || !Number.isFinite(amount) || amount < 0) {
          return setError('El monto del extra "' + concept + '" debe ser un número mayor o igual a 0.');
        }
        out.push({ id: uid(), concept, amount });
      }
      values.extras = out;
      if ((values.net as number) > (values.gross as number)) return setError("El neto no puede ser mayor que el bruto.");
      if ((values.other as number) > (values.gross as number) - (values.net as number)) {
        return setError("Los otros descuentos no pueden superar la diferencia entre bruto y neto.");
      }
    }

    commit(values);
    close();
  }

  /** Aplica el cambio en pantalla y lo manda al servidor. */
  function commit(values: Record<string, unknown>) {
    if (!form || !kind) return;
    const id = item?.id ?? uid();
    const row = { ...(item ?? {}), ...values, id } as Row;

    switch (kind) {
      case "account":
        mutate((d) => upsertIn(d.accounts, row as never));
        save(() => act.saveAccount(row));
        break;
      case "card": {
        const { purchases: _p, ...card } = row;
        mutate((d) => upsertIn(d.cards, { purchases: [], ...row } as never));
        save(() => act.saveCard(card));
        break;
      }
      case "purchase": {
        const cardId = form.parentId!;
        mutate((d) => { const c = d.cards.find((x) => x.id === cardId); if (c) upsertIn(c.purchases, row as never); });
        save(() => act.savePurchase(cardId, row));
        break;
      }
      case "debt":
        mutate((d) => upsertIn(d.debts, row as never));
        save(() => act.saveDebt(row));
        break;
      case "crypto":
        mutate((d) => upsertIn(d.crypto, row as never));
        save(() => act.saveCrypto(row));
        break;
      case "budget": {
        const key = budgetSel || ym(0);
        setBudgetSel(key);
        setBudgetNote("");
        mutate((d) => { d.budgets[key] ??= []; upsertIn(d.budgets[key], row as never); });
        save(() => act.saveBudgetItem(key, row));
        break;
      }
      case "salary": {
        const sal = { hours: 0, ...row };
        mutate((d) => upsertIn(d.salaries, sal as never));
        save(() => act.saveSalary(sal));
        break;
      }
      case "listItem": {
        const wish = { done: false, ...row };
        setListTab(values.kind === "wish" ? "wish" : "buy");
        mutate((d) => upsertIn(d.wishlist, wish as never));
        save(() => act.saveWish(wish));
        break;
      }
    }
  }

  function onDelete() {
    if (!item || !kind || !form) return;
    if (!armed) { setArmed(true); return; }
    const id = item.id;
    const drop = <T extends { id: string }>(list: T[]) => list.filter((x) => x.id !== id);
    switch (kind) {
      case "account": mutate((d) => { d.accounts = drop(d.accounts); }); save(() => act.deleteAccount(id)); break;
      case "card": mutate((d) => { d.cards = drop(d.cards); }); save(() => act.deleteCard(id)); break;
      case "debt": mutate((d) => { d.debts = drop(d.debts); }); save(() => act.deleteDebt(id)); break;
      case "crypto": mutate((d) => { d.crypto = drop(d.crypto); }); save(() => act.deleteCrypto(id)); break;
      case "salary": mutate((d) => { d.salaries = drop(d.salaries); }); save(() => act.deleteSalary(id)); break;
      case "listItem": mutate((d) => { d.wishlist = drop(d.wishlist); }); save(() => act.deleteWish(id)); break;
      case "purchase": {
        const cardId = form.parentId;
        mutate((d) => { const c = d.cards.find((x) => x.id === cardId); if (c) c.purchases = drop(c.purchases); });
        save(() => act.deletePurchase(id));
        break;
      }
      case "budget": {
        const key = budgetSel || ym(0);
        setBudgetNote("");
        mutate((d) => { d.budgets[key] = drop(d.budgets[key] ?? []); });
        save(() => act.deleteBudgetItem(id));
        break;
      }
    }
    close();
  }

  const employers = [...new Set(state.salaries.map((r) => str(r.employer).trim()).filter(Boolean))];

  return (
    <div className="modal">
      <div className="modal-backdrop" onClick={close} />
      <form ref={formRef} className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"
        noValidate onSubmit={onSubmit} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}>
        <h3 id="modal-title">{(item ? "Editar " : "Agregar ") + schema.title}</h3>
        <div className="fields">
          {schema.fields.map((f) => {
            const fid = "f-" + f.k;
            const def = typeof f.def === "function" ? f.def(state, { listTab }) : f.def;
            const value = item ? item[f.k] : def;
            return (
              <div className="field" key={f.k}>
                <label htmlFor={fid}>{f.label}</label>
                {f.type === "select" ? (
                  <select id={fid} name={f.k} defaultValue={str(value) || f.options![0][0]}>
                    {f.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                ) : (
                  <input
                    id={fid} name={f.k}
                    type={f.type}
                    inputMode={f.type === "number" && !f.int ? "decimal" : undefined}
                    step={f.type === "number" ? (f.int ? "1" : "any") : undefined}
                    min={f.type === "number" ? (f.int ? "1" : f.neg ? undefined : "0") : undefined}
                    list={f.list} placeholder={f.ph} autoComplete="off"
                    defaultValue={value === undefined || value === null || (f.opt && f.type === "number" && n(value) === 0) ? "" : String(value)}
                  />
                )}
                {f.hint ? <p className="hint">{f.hint}</p> : null}
              </div>
            );
          })}
        </div>

        {kind === "salary" ? (
          <div className="extras">
            <h4 className="sec">Extras</h4>
            <p className="hint">Ingresos adicionales de este mes que no están en el bruto ni en el neto: horas extra, bonos, viáticos…</p>
            {extras.length ? extras.map((x, i) => (
              <div className="extra-row" key={i}>
                <input type="text" value={x.concept} autoComplete="off" placeholder="Horas extra, bono, viáticos…"
                  aria-label={"Concepto del extra " + (i + 1)}
                  onChange={(e) => setExtras((l) => l.map((y, j) => (j === i ? { ...y, concept: e.target.value } : y)))} />
                <input type="number" inputMode="decimal" step="any" min="0" value={x.amount} placeholder="Monto"
                  aria-label={"Monto del extra " + (i + 1)}
                  onChange={(e) => setExtras((l) => l.map((y, j) => (j === i ? { ...y, amount: e.target.value } : y)))} />
                <button type="button" className="icon-x" aria-label={"Quitar el extra " + (i + 1)}
                  onClick={() => setExtras((l) => l.filter((_, j) => j !== i))}>×</button>
              </div>
            )) : <p className="hint">Todavía no agregaste extras.</p>}
            <button type="button" className="btn" onClick={() => setExtras((l) => [...l, { concept: "", amount: "" }])}>Agregar extra</button>
          </div>
        ) : null}

        <p className="form-error" role="alert">{error}</p>
        <div className="modal-actions">
          {item ? (
            <button type="button" className="btn btn-danger" onClick={onDelete}>
              {armed ? "Confirmar eliminación" : "Eliminar"}
            </button>
          ) : null}
          <span className="spacer" />
          <button type="button" className="btn" onClick={close}>Cancelar</button>
          <button type="submit" className="btn btn-primary">Guardar</button>
        </div>
      </form>
      <datalist id="employers">{employers.map((v) => <option key={v} value={v} />)}</datalist>
    </div>
  );
}

export function EntitiesDatalist() {
  const list = ["Banco Nación", "Banco Provincia", "Galicia", "Santander", "BBVA", "Macro", "ICBC", "Brubank",
    "Mercado Pago", "Ualá", "Naranja X", "Personal Pay", "Lemon", "Belo", "Binance"];
  return <datalist id="entities">{list.map((v) => <option key={v} value={v} />)}</datalist>;
}
