"use client";

/* Estado de la interfaz + guardado en el servidor.
   Cada cambio se aplica al instante en pantalla (optimista) y luego
   se envía a una acción del servidor. Next.js ejecuta las acciones de a una,
   en orden, así que los cambios llegan a la base en la misma secuencia. */

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import type { State } from "@/lib/types";

export type SaveStatus = "idle" | "saving" | "error";

export type FormKind = "account" | "card" | "debt" | "crypto" | "purchase" | "budget" | "salary" | "listItem";
export interface FormRequest {
  kind: FormKind;
  id?: string;
  parentId?: string; // tarjeta de un consumo
  returnFocus?: HTMLElement | null;
}

interface Ctx {
  state: State;
  mutate: (fn: (draft: State) => void) => void;
  save: (fn: () => Promise<unknown>) => void;
  status: SaveStatus;
  form: FormRequest | null;
  openForm: (req: FormRequest) => void;
  closeForm: () => void;
  budgetSel: string | null;
  setBudgetSel: (k: string | null) => void;
  budgetNote: string;
  setBudgetNote: (s: string) => void;
  listTab: "buy" | "wish";
  setListTab: (t: "buy" | "wish") => void;
  detailId: string | null;
  setDetailId: (id: string | null) => void;
}

const DashCtx = createContext<Ctx | null>(null);

export function useDash() {
  const c = useContext(DashCtx);
  if (!c) throw new Error("useDash fuera de DashProvider");
  return c;
}

export function DashProvider({ initial, children }: { initial: State; children: React.ReactNode }) {
  const [state, setState] = useState(initial);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [form, setForm] = useState<FormRequest | null>(null);
  const [budgetSel, setBudgetSel] = useState<string | null>(null);
  const [budgetNote, setBudgetNote] = useState("");
  const [listTab, setListTab] = useState<"buy" | "wish">("buy");
  const [detailId, setDetailId] = useState<string | null>(null);
  const pending = useRef(0);
  const failed = useRef(false);

  const mutate = useCallback((fn: (draft: State) => void) => {
    setState((prev) => {
      const draft = structuredClone(prev);
      fn(draft);
      return draft;
    });
  }, []);

  const save = useCallback((fn: () => Promise<unknown>) => {
    pending.current += 1;
    setStatus(failed.current ? "error" : "saving");
    fn()
      .catch((err) => {
        console.error(err);
        failed.current = true;
      })
      .finally(() => {
        pending.current -= 1;
        if (pending.current === 0) setStatus(failed.current ? "error" : "idle");
      });
  }, []);

  const openForm = useCallback((req: FormRequest) => setForm(req), []);
  const closeForm = useCallback(() => setForm(null), []);

  const value = useMemo<Ctx>(() => ({
    state, mutate, save, status, form, openForm, closeForm,
    budgetSel, setBudgetSel, budgetNote, setBudgetNote, listTab, setListTab, detailId, setDetailId,
  }), [state, mutate, save, status, form, openForm, closeForm, budgetSel, budgetNote, listTab, detailId]);

  return <DashCtx.Provider value={value}>{children}</DashCtx.Provider>;
}

export function SaveStatusText() {
  const { status } = useDash();
  const text = status === "saving" ? "Guardando…"
    : status === "error" ? "No se pudo guardar algún cambio. Recargá la página para ver lo que quedó guardado."
    : "Guardado en tu cuenta.";
  return <p className={"muted save-status" + (status === "error" ? " err" : "")} role="status">{text}</p>;
}
