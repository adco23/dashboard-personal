"use client";

import { useState } from "react";
import * as act from "@/app/actions";
import { money, nz, safeLink, str, wishCalc } from "@/lib/calc";
import type { WishItem } from "@/lib/types";
import { PRIORITIES } from "./FormModal";
import { SaveStatusText, useDash } from "./store";

const PRIORITY_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

export function Lista() {
  const { state, mutate, save, openForm, listTab, setListTab } = useDash();
  const [clearArmed, setClearArmed] = useState(false);

  const all = state.wishlist;
  const counts = { buy: 0, wish: 0 };
  all.forEach((w) => { counts[w.kind] += 1; });
  const items = all.filter((w) => w.kind === listTab);
  const done = items.filter((w) => w.done);
  const tot = { ars: 0, usd: 0 };
  for (const w of items) {
    if (w.done) continue;
    const c = wishCalc(w);
    if (c.cur === "USD") tot.usd += c.total; else tot.ars += c.total;
  }
  const verb = listTab === "wish" ? "conseguidos" : "comprados";

  const switchTab = (tab: "buy" | "wish") => { setListTab(tab); setClearArmed(false); };

  const toggle = (w: WishItem, checked: boolean) => {
    setClearArmed(false);
    mutate((d) => { const x = d.wishlist.find((y) => y.id === w.id); if (x) x.done = checked; });
    save(() => act.setWishDone(w.id, checked));
  };

  const clearDone = () => {
    if (!done.length) return;
    if (!clearArmed) { setClearArmed(true); return; }
    const kind = listTab;
    mutate((d) => { d.wishlist = d.wishlist.filter((w) => !(w.kind === kind && w.done)); });
    save(() => act.clearDoneWishes(kind));
    setClearArmed(false);
  };

  const sorted = [...items].sort((a, b) =>
    (a.done ? 1 : 0) - (b.done ? 1 : 0) ||
    (PRIORITY_RANK[a.priority] ?? 3) - (PRIORITY_RANK[b.priority] ?? 3) ||
    str(a.name).localeCompare(str(b.name), "es"));

  return (
    <section aria-labelledby="list-title">
      <div className="view-head">
        <div>
          <h2 id="list-title">Compras y deseos</h2>
          <SaveStatusText />
        </div>
        <div className="controls">
          <div className="seg" role="group" aria-label="Lista">
            <button type="button" aria-pressed={listTab === "buy"} onClick={() => switchTab("buy")}>Compras ({counts.buy})</button>
            <button type="button" aria-pressed={listTab === "wish"} onClick={() => switchTab("wish")}>Deseos ({counts.wish})</button>
          </div>
          <button className="btn btn-primary" type="button" onClick={(e) => openForm({ kind: "listItem", returnFocus: e.currentTarget })}>
            Agregar
          </button>
        </div>
      </div>

      <section className="card list-sum" aria-label="Resumen de la lista">
        <div className="sum-row">
          <div>
            <p className="muted">{items.length ? done.length + " de " + items.length + " " + verb : ""}</p>
            <p className="big sm">{items.length ? "Pendiente: " + nz(tot) : ""}</p>
          </div>
          {done.length ? (
            <button className="btn" type="button" onClick={clearDone}>
              {clearArmed ? "Confirmar: quitar " + done.length : "Quitar " + verb}
            </button>
          ) : null}
        </div>
        <div className="meter" role="img" aria-label="Avance de la lista">
          <div style={{ width: items.length ? (done.length / items.length) * 100 + "%" : "0%" }} />
        </div>
      </section>

      <section className="card" aria-label="Artículos">
        <ul className="rows">
          {!items.length ? (
            <li className="empty">{listTab === "wish" ? "Aún no agregaste deseos." : "Tu lista de compras está vacía."}</li>
          ) : sorted.map((w) => {
            const c = wishCalc(w);
            const v = w.kind === "wish" ? "conseguido" : "comprado";
            const prio = PRIORITIES.find(([k]) => k === w.priority);
            const link = safeLink(w.link);
            const meta: React.ReactNode[] = [];
            if (prio) meta.push(<span key="p" className={"pill" + (prio[0] === "high" ? " warn" : "")}>{"Prioridad " + prio[1].toLowerCase()}</span>);
            if (c.qty > 1) meta.push(<span key="q">{c.unit > 0 ? c.qty + " × " + money(c.cur, c.unit) : "Cantidad: " + c.qty}</span>);
            if (link) meta.push(<a key="l" className="w-link" href={link.href} target="_blank" rel="noopener noreferrer">{link.host}</a>);
            return (
              <li key={w.id} className={"wish" + (w.done ? " done" : "")}>
                <input type="checkbox" className="w-check" checked={w.done}
                  aria-label={"Marcar «" + w.name + "» como " + v} onChange={(e) => toggle(w, e.target.checked)} />
                <div>
                  <button type="button" className="w-name" title="Editar"
                    onClick={(e) => openForm({ kind: "listItem", id: w.id, returnFocus: e.currentTarget })}>{w.name}</button>
                  {meta.length ? <div className="w-meta">{meta}</div> : null}
                  {w.note ? <div className="w-note">{w.note}</div> : null}
                </div>
                <div className="w-price">{c.unit > 0 ? money(c.cur, c.total) : ""}</div>
              </li>
            );
          })}
        </ul>
      </section>
    </section>
  );
}
