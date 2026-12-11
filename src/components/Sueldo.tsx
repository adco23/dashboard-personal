"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as act from "@/app/actions";
import {
  cap, compact, extrasTotal, hoursFmt, keyLabel, money, monthIdx, monthLabel, n, pctFmt, salaryCalc, sortedSalaries,
} from "@/lib/calc";
import type { Cur, Salary } from "@/lib/types";
import { SaveStatusText, useDash } from "./store";

export function Sueldo() {
  const { state, mutate, save, openForm } = useDash();
  const recs = sortedSalaries(state.salaries);
  const latest = recs[recs.length - 1];
  const wh = state.weeklyHours;
  const whRef = useRef<HTMLInputElement>(null);
  const chartsRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ id: string; btn: HTMLButtonElement } | null>(null);
  const [calc, setCalc] = useState<{ id: string; back: HTMLElement | null } | null>(null);

  useEffect(() => {
    if (whRef.current && document.activeElement !== whRef.current) whRef.current.value = String(wh);
  }, [wh]);

  useLayoutEffect(() => {
    chartsRef.current?.querySelectorAll<HTMLElement>(".chart-scroll").forEach((sc) => { sc.scrollLeft = sc.scrollWidth; });
  }, [recs.length]);

  const setWeekly = (el: HTMLInputElement) => {
    const v = Number(el.value);
    if (el.value !== "" && Number.isFinite(v) && v > 0 && v <= 80) {
      mutate((d) => { d.weeklyHours = v; });
      save(() => act.updateSettings({ weeklyHours: v }));
    } else el.value = String(wh);
  };

  let tiles: { net: string; netSub: string; gross: string; grossSub: string; disc: string; discSub: string; hour: string; hourSub: string };
  if (!latest) {
    tiles = { net: "—", netSub: "Agrega tu primer sueldo para ver el historial.", gross: "—", grossSub: "", disc: "—", discSub: "", hour: "—", hourSub: "" };
  } else {
    const c = salaryCalc(latest, wh);
    const prev = recs.slice(0, -1).reverse().find((r) => r.currency === c.cur);
    let delta = "";
    if (prev && n(prev.net) > 0) {
      const p = ((c.net - n(prev.net)) / n(prev.net)) * 100;
      delta = (p >= 0 ? "▲ " : "▼ ") + pctFmt.format(Math.abs(p)) + "% vs " + monthLabel(monthIdx(prev.month)!);
    }
    tiles = {
      net: money(c.cur, c.net),
      netSub: cap(keyLabel(latest.month)) + (delta ? " · " + delta : ""),
      gross: money(c.cur, c.gross),
      grossSub: "Antes de descuentos",
      disc: money(c.cur, c.disc),
      discSub: (c.gross > 0 ? pctFmt.format((c.disc / c.gross) * 100) + "% del bruto · " : "") +
        "Ley " + money(c.cur, c.law) + " · Otros " + money(c.cur, c.other),
      hour: money(c.cur, c.hNet) + " /h",
      hourSub: "Bruto " + money(c.cur, c.hGross) + " /h · " + hoursFmt.format(c.hours) + " horas" +
        (n(latest.hours) > 0 ? "" : " (jornada de " + hoursFmt.format(wh) + " h por semana)"),
    };
  }

  const blocks = (["ARS", "USD"] as Cur[])
    .map((cur) => ({ cur, list: recs.filter((r) => r.currency === cur).slice(-12) }))
    .filter((b) => b.list.length);

  return (
    <section aria-labelledby="sal-title">
      <div className="view-head">
        <div>
          <h2 id="sal-title">Sueldo</h2>
          <SaveStatusText />
        </div>
        <div className="controls">
          <label className="fx" htmlFor="weekly-hours"><span>Jornada</span>
            <input ref={whRef} id="weekly-hours" type="number" inputMode="decimal" min="1" max="80" step="any" autoComplete="off"
              defaultValue={wh} onBlur={(e) => setWeekly(e.currentTarget)}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
            <span>horas por semana</span>
          </label>
          <button className="btn btn-primary" type="button" onClick={(e) => openForm({ kind: "salary", returnFocus: e.currentTarget })}>
            Agregar sueldo
          </button>
        </div>
      </div>

      <div className="tiles four">
        <article className="tile tile-main"><h3>Sueldo neto</h3><p className="big">{tiles.net}</p><p className="sub">{tiles.netSub}</p></article>
        <article className="tile"><h3>Sueldo bruto</h3><p className="big">{tiles.gross}</p><p className="sub">{tiles.grossSub}</p></article>
        <article className="tile"><h3>Descuentos</h3><p className="big">{tiles.disc}</p><p className="sub">{tiles.discSub}</p></article>
        <article className="tile"><h3>Neto por hora</h3><p className="big">{tiles.hour}</p><p className="sub">{tiles.hourSub}</p></article>
      </div>

      <div className="panel-grid">
        <section className="card" aria-labelledby="h-salchart">
          <div className="card-head"><h3 id="h-salchart">Evolución</h3></div>
          <div ref={chartsRef}>
            {!recs.length ? <p className="empty">El gráfico aparece cuando cargas sueldos.</p> : (
              <>
                <ul className="chart-legend">
                  {[["net", "Neto"], ["oth", "Otros descuentos"], ["law", "Retenciones de ley"]].map(([c, l]) => (
                    <li key={c}><span className={"sw " + c} />{l}</li>
                  ))}
                </ul>
                {blocks.map((b) => <SalaryChart key={b.cur} cur={b.cur} list={b.list} wh={wh} />)}
                <p className="muted">El alto de cada barra es el sueldo bruto.</p>
              </>
            )}
          </div>
        </section>
        <section className="card" aria-labelledby="h-salhist">
          <div className="card-head"><h3 id="h-salhist">Historial</h3></div>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">Mes</th>
                  <th scope="col">Empleador / trabajo</th>
                  <th scope="col">Bruto</th>
                  <th scope="col">Neto</th>
                  <th scope="col" className="act">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {!recs.length ? (
                  <tr><td colSpan={5} className="empty">Aún no cargaste sueldos.</td></tr>
                ) : [...recs].reverse().map((r) => {
                  const c = salaryCalc(r, wh);
                  const month = cap(keyLabel(r.month));
                  return (
                    <tr key={r.id}>
                      <td>{month}{c.cur === "USD" ? <span className="pill usd">USD</span> : null}</td>
                      <td title={r.employer}>{r.employer || "—"}</td>
                      <td>{money(c.cur, c.gross)}</td>
                      <td className="strong">{money(c.cur, c.net)}</td>
                      <td className="act">
                        <button type="button" className="kebab" aria-label={"Acciones del sueldo de " + month}
                          aria-haspopup="menu" aria-expanded={menu?.id === r.id}
                          onClick={(e) => { const btn = e.currentTarget; setMenu((m) => (m?.id === r.id ? null : { id: r.id, btn })); }}>
                          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="12" cy="19" r="1.7" /></svg>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {menu ? (
        <RowMenu anchor={menu.btn} onClose={(restore) => { if (restore) menu.btn.focus(); setMenu(null); }}
          onEdit={() => { openForm({ kind: "salary", id: menu.id, returnFocus: menu.btn }); setMenu(null); }}
          onCalc={() => { setCalc({ id: menu.id, back: menu.btn }); setMenu(null); }} />
      ) : null}
      {calc ? <CalcModal id={calc.id} onClose={() => { calc.back?.focus(); setCalc(null); }} /> : null}
    </section>
  );
}

function SalaryChart({ cur, list, wh }: { cur: Cur; list: Salary[]; wh: number }) {
  const calcs = list.map((r) => salaryCalc(r, wh));
  const max = Math.max(...calcs.map((c) => c.gross), 0);
  const word = cur === "USD" ? "dólares" : "pesos";
  return (
    <div className="chart-block">
      <h5>Sueldo mensual en {word}</h5>
      <div className="chart-scroll" role="img" aria-label={"Sueldo mensual en " + word}>
        <div className="chart">
          {list.map((r, k) => {
            const c = calcs[k];
            const pct = (v: number) => (c.gross > 0 ? (v / c.gross) * 100 : 0) + "%";
            return (
              <div key={r.id} className="col"
                title={cap(keyLabel(r.month)) + " · Bruto " + money(cur, c.gross) + " · Neto " + money(cur, c.net) +
                  " · Otros " + money(cur, c.other) + " · Ley " + money(cur, c.law)}>
                <span className="val">{c.gross ? compact.format(c.gross) : ""}</span>
                <div className="bar-wrap">
                  <div className="stack" style={{ height: (max && c.gross ? Math.max(3, (c.gross / max) * 100) : 0) + "%" }}>
                    <i className="net" style={{ height: pct(c.net) }} />
                    <i className="oth" style={{ height: pct(c.other) }} />
                    <i className="law" style={{ height: pct(c.law) }} />
                  </div>
                </div>
                <span className="mon">{monthLabel(monthIdx(r.month)!)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function RowMenu({ anchor, onClose, onEdit, onCalc }: {
  anchor: HTMLElement; onClose: (restoreFocus: boolean) => void; onEdit: () => void; onCalc: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: -9999, top: -9999 });

  useLayoutEffect(() => {
    const m = ref.current!;
    const r = anchor.getBoundingClientRect();
    const left = Math.min(Math.max(8, r.right - m.offsetWidth), window.innerWidth - m.offsetWidth - 8);
    let top = r.bottom + 4;
    if (top + m.offsetHeight > window.innerHeight - 8) top = Math.max(8, r.top - m.offsetHeight - 4);
    setPos({ left, top });
    m.querySelector("button")?.focus();
  }, [anchor]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Element;
      if (!t.closest(".menu") && !t.closest(".kebab")) onClose(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(true); };
    const onMove = () => onClose(false);
    document.addEventListener("click", onDoc);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("click", onDoc);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [onClose]);

  const onArrows = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = Array.from(ref.current!.querySelectorAll("button"));
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
  };

  return (
    <div ref={ref} className="menu" role="menu" aria-label="Acciones del sueldo" style={pos} onKeyDown={onArrows}>
      <button type="button" role="menuitem" onClick={onEdit}>Editar</button>
      <button type="button" role="menuitem" onClick={onCalc}>Calcular neto por hora</button>
    </div>
  );
}

function CalcModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, mutate, save } = useDash();
  const r = state.salaries.find((x) => x.id === id);
  const [hours, setHours] = useState(r && n(r.hours) > 0 ? String(n(r.hours)) : "");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  if (!r) return null;

  const def = (state.weeklyHours * 52) / 12;
  const c = salaryCalc(r, state.weeklyHours);
  const typed = Number(hours);
  const h = typed > 0 ? typed : def;
  const extras = extrasTotal(r);
  const rows: [string, string, boolean?][] = [["Neto del mes", money(c.cur, c.net)]];
  if (extras > 0) rows.push(["Extras del mes", money(c.cur, extras)]);
  rows.push(["Horas del mes", hoursFmt.format(h)]);
  rows.push(["Neto por hora", money(c.cur, c.net / h) + " /h", true]);
  rows.push(["Bruto por hora", money(c.cur, c.gross / h) + " /h"]);
  if (extras > 0) rows.push(["Neto + extras por hora", money(c.cur, (c.net + extras) / h) + " /h", true]);

  const onSave = () => {
    const raw = hours.trim();
    const v = Number(raw);
    if (raw !== "" && (!Number.isFinite(v) || v <= 0 || v > 744)) {
      setError("Las horas del mes deben ser un número entre 1 y 744, o déjalo vacío para usar tu jornada.");
      return;
    }
    const value = raw === "" ? 0 : v;
    mutate((d) => { const s = d.salaries.find((x) => x.id === id); if (s) s.hours = value; });
    save(() => act.setSalaryHours(id, value));
    onClose();
  };

  return (
    <div className="modal" onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <div className="modal-backdrop" onClick={onClose} />
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="calc-title">
        <h3 id="calc-title">Neto por hora</h3>
        <p className="muted">{cap(keyLabel(r.month)) + (r.employer ? " · " + r.employer : "")}</p>
        <div className="field calc-field">
          <label htmlFor="calc-hours">Horas trabajadas en el mes</label>
          <input ref={inputRef} id="calc-hours" type="number" inputMode="decimal" min="1" max="744" step="any" autoComplete="off"
            placeholder={hoursFmt.format(def)} value={hours} onChange={(e) => setHours(e.target.value)} />
          <p className="hint">{"Si lo dejas vacío se usa tu jornada de " + hoursFmt.format(state.weeklyHours) +
            " horas por semana (" + hoursFmt.format(def) + " horas al mes)."}</p>
        </div>
        <dl className="kv calc-kv">
          {rows.map(([label, value, total]) => [
            <dt key={label + "t"} className={total ? "total" : undefined}>{label}</dt>,
            <dd key={label + "d"} className={total ? "total" : undefined}>{value}</dd>,
          ])}
        </dl>
        <p className="form-error" role="alert">{error}</p>
        <div className="modal-actions">
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>Cerrar</button>
          <button type="button" className="btn btn-primary" onClick={onSave}>Guardar horas</button>
        </div>
      </section>
    </div>
  );
}
