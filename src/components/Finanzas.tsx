"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import * as act from "@/app/actions";
import {
  bucketText, budgetStatus, cap, compact, conv, dayLabel, fmtQty, idxKey, keyLabel, money, monthIdx,
  monthLabel, n, nowIdx, nz, parseDate, purchaseInfo, str, totals, uid, ym,
  type PurchaseInfo, type Totals,
} from "@/lib/calc";
import type { Card, Cur, Purchase } from "@/lib/types";
import { SaveStatusText, useDash } from "./store";

const Empty = ({ children }: { children: React.ReactNode }) => <li className="empty">{children}</li>;

export function Finanzas() {
  const { state, mutate, save, openForm } = useDash();
  const t = totals(state);
  const cur = state.cur;
  const net = conv(t.net, cur, state.fx), assets = conv(t.assets, cur, state.fx), liab = conv(t.liab, cur, state.fx);
  const needFx = "Ingresa la cotización del dólar para consolidar.";
  const fxRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (fxRef.current && document.activeElement !== fxRef.current) fxRef.current.value = state.fx ? String(state.fx) : "";
  }, [state.fx]);

  const setCur = (c: Cur) => {
    if (c === state.cur) return;
    mutate((d) => { d.cur = c; });
    save(() => act.updateSettings({ currency: c }));
  };
  const setFx = (raw: string) => {
    const v = Number(raw);
    const fx = raw !== "" && Number.isFinite(v) && v > 0 ? v : null;
    mutate((d) => { d.fx = fx; });
    save(() => act.updateSettings({ fx }));
  };

  const add = (kind: "account" | "card" | "debt" | "crypto" | "budget") => (e: React.MouseEvent<HTMLButtonElement>) =>
    openForm({ kind, returnFocus: e.currentTarget });

  return (
    <section aria-labelledby="fin-title">
      <div className="view-head">
        <div>
          <h2 id="fin-title">Finanzas</h2>
          <SaveStatusText />
        </div>
        <div className="controls">
          <div className="seg" role="group" aria-label="Moneda del resumen">
            {(["ARS", "USD"] as Cur[]).map((c) => (
              <button key={c} type="button" aria-pressed={c === cur} onClick={() => setCur(c)}>{c}</button>
            ))}
          </div>
          <label className="fx" htmlFor="fx"><span>1 USD =</span>
            <input ref={fxRef} id="fx" name="fx" type="number" inputMode="decimal" min="0" step="any" placeholder="Cotización"
              autoComplete="off" defaultValue={state.fx ?? ""} onBlur={(e) => setFx(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
            <span>ARS</span>
          </label>
        </div>
      </div>

      <div className="tiles">
        <article className="tile tile-main">
          <h3>Patrimonio neto</h3>
          <p className={"big" + (net != null && net < 0 ? " neg" : "")}>{net == null ? "—" : money(cur, net)}</p>
          <p className="sub">{net == null ? needFx
            : (t.assets.usd !== 0 || t.liab.usd !== 0) && state.fx ? "Cotización: 1 USD = " + money("ARS", state.fx) : "Activos menos pasivos"}</p>
        </article>
        <article className="tile">
          <h3>Activos</h3>
          <p className="big">{assets == null ? "—" : money(cur, assets)}</p>
          <p className="sub">{bucketText(t.assets)}</p>
        </article>
        <article className="tile">
          <h3>Pasivos</h3>
          <p className="big">{liab == null ? "—" : money(cur, liab)}</p>
          <p className="sub">{bucketText(t.liab)}</p>
        </article>
      </div>

      <div className="panel-grid two">
        <section className="card" aria-labelledby="h-bycur">
          <div className="card-head"><h3 id="h-bycur">Por moneda</h3></div>
          <div className="split">
            <div>
              <h4>Pesos (ARS)</h4>
              <KV rows={[
                ["Cuentas y billeteras", money("ARS", t.accArs)],
                ["Tarjetas a pagar", money("ARS", t.cardArs)],
                ["Deudas", money("ARS", t.debtArs)],
                ["Neto", money("ARS", t.net.ars), true, t.net.ars < 0],
              ]} />
            </div>
            <div>
              <h4>Dólares (USD)</h4>
              <KV rows={[
                ["Cuentas y billeteras", money("USD", t.accUsd)],
                ["Cripto", money("USD", t.cryptoUsd)],
                ["Tarjetas a pagar", money("USD", t.cardUsd)],
                ["Deudas", money("USD", t.debtUsd)],
                ["Neto", money("USD", t.net.usd), true, t.net.usd < 0],
              ]} />
            </div>
          </div>
        </section>
        <section className="card" aria-labelledby="h-comp">
          <div className="card-head"><h3 id="h-comp">Composición de activos</h3></div>
          <Composition t={t} cur={cur} fx={state.fx} />
        </section>
      </div>

      <div className="panel-grid two">
        <section className="card" aria-labelledby="h-accounts">
          <header className="card-head">
            <div><h3 id="h-accounts">Cuentas y billeteras</h3>
              <p className="muted">{state.accounts.length ? bucketText({ ars: t.accArs, usd: t.accUsd }) : ""}</p></div>
            <button className="btn btn-primary" type="button" onClick={add("account")}>Agregar</button>
          </header>
          <ul className="rows">
            {!state.accounts.length ? <Empty>Aún no agregaste cuentas ni billeteras.</Empty> :
              [...state.accounts].sort((a, b) => str(a.entity).localeCompare(str(b.entity), "es")).map((a) => (
                <li key={a.id}>
                  <button type="button" className="row" onClick={(e) => openForm({ kind: "account", id: a.id, returnFocus: e.currentTarget })}>
                    <div>
                      <div className="row-title">{a.entity + (a.name ? " · " + a.name : "")}</div>
                      <div className="row-meta">
                        <span className="pill">{a.type === "wallet" ? "Billetera virtual" : "Banco"}</span>
                        <span className={"pill" + (a.currency === "USD" ? " usd" : "")}>{a.currency}</span>
                      </div>
                    </div>
                    <div className={"row-amt" + (n(a.balance) < 0 ? " neg" : "")}>{money(a.currency, n(a.balance))}</div>
                  </button>
                </li>
              ))}
          </ul>
        </section>

        <section className="card" aria-labelledby="h-cards">
          <header className="card-head">
            <div><h3 id="h-cards">Tarjetas de crédito</h3>
              <p className="muted">{state.cards.length ? bucketText({ ars: t.cardArs, usd: t.cardUsd }) : ""}</p></div>
            <button className="btn btn-primary" type="button" onClick={add("card")}>Agregar</button>
          </header>
          <CardList />
        </section>

        <section className="card" aria-labelledby="h-debts">
          <header className="card-head">
            <div><h3 id="h-debts">Deudas</h3>
              <p className="muted">{state.debts.length ? bucketText({ ars: t.debtArs, usd: t.debtUsd }) : ""}</p></div>
            <button className="btn btn-primary" type="button" onClick={add("debt")}>Agregar</button>
          </header>
          <ul className="rows">
            {!state.debts.length ? <Empty>Aún no agregaste deudas.</Empty> : state.debts.map((d) => (
              <li key={d.id}>
                <button type="button" className="row" onClick={(e) => openForm({ kind: "debt", id: d.id, returnFocus: e.currentTarget })}>
                  <div>
                    <div className="row-title">{d.concept}</div>
                    <div className="row-meta"><span className={"pill" + (d.currency === "USD" ? " usd" : "")}>{d.currency}</span></div>
                  </div>
                  <div className="row-amt">{money(d.currency, n(d.amount))}</div>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="card" aria-labelledby="h-crypto">
          <header className="card-head">
            <div><h3 id="h-crypto">Cripto</h3>
              <p className="muted">{state.crypto.length ? money("USD", t.cryptoUsd) : ""}</p></div>
            <button className="btn btn-primary" type="button" onClick={add("crypto")}>Agregar</button>
          </header>
          <ul className="rows">
            {!state.crypto.length ? <Empty>Aún no agregaste criptomonedas.</Empty> : state.crypto.map((c) => (
              <li key={c.id}>
                <button type="button" className="row" onClick={(e) => openForm({ kind: "crypto", id: c.id, returnFocus: e.currentTarget })}>
                  <div>
                    <div className="row-title">{c.symbol + (c.platform ? " · " + c.platform : "")}</div>
                    <div className="row-meta">{fmtQty.format(n(c.qty)) + " × " + money("USD", n(c.price))}</div>
                  </div>
                  <div className="row-amt">{money("USD", n(c.qty) * n(c.price))}</div>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <Budget />
      </div>
      <CardDetail />
    </section>
  );
}

function KV({ rows }: { rows: [string, string, boolean?, boolean?][] }) {
  return (
    <dl className="kv">
      {rows.map(([label, value, total, bad]) => [
        <dt key={label + "t"} className={total ? "total" : undefined}>{label}</dt>,
        <dd key={label + "d"} className={((total ? "total " : "") + (bad ? "neg" : "")) || undefined}>{value}</dd>,
      ])}
    </dl>
  );
}

function Composition({ t, cur, fx }: { t: Totals; cur: Cur; fx: number | null }) {
  const parts = [
    { label: "Cuentas en pesos", color: "var(--c1)", v: conv({ ars: Math.max(0, t.accArs), usd: 0 }, cur, fx) },
    { label: "Cuentas en dólares", color: "var(--c2)", v: conv({ ars: 0, usd: Math.max(0, t.accUsd) }, cur, fx) },
    { label: "Cripto", color: "var(--c3)", v: conv({ ars: 0, usd: Math.max(0, t.cryptoUsd) }, cur, fx) },
  ];
  if (parts.some((p) => p.v == null)) return <p className="empty">Ingresa la cotización del dólar para ver la composición.</p>;
  const ps = parts as { label: string; color: string; v: number }[];
  const total = ps.reduce((s, p) => s + p.v, 0);
  if (total <= 0) return <p className="empty">Aún no hay activos cargados.</p>;
  return (
    <>
      <div className="bar" role="img" aria-label="Composición de activos">
        {ps.filter((p) => p.v > 0).map((p) => (
          <span key={p.label} style={{ width: (p.v / total) * 100 + "%", background: p.color }} title={p.label} />
        ))}
      </div>
      <ul className="legend">
        {ps.map((p) => (
          <li key={p.label}>
            <span className="sw" style={{ background: p.color }} />
            <span>{p.label}</span>
            <span>{money(cur, p.v)}</span>
            <span className="pct">{Math.round((p.v / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function CardList() {
  const { state, setDetailId } = useDash();
  if (!state.cards.length) return <ul className="rows"><Empty>Aún no agregaste tarjetas.</Empty></ul>;
  return (
    <ul className="rows">
      {[...state.cards].sort((a, b) => str(a.bank).localeCompare(str(b.bank), "es")).map((c) => {
        const limit = n(c.limit);
        const owed = n(c.owedArs) + (state.fx ? n(c.owedUsd) * state.fx : 0);
        const pct = limit > 0 ? (owed / limit) * 100 : 0;
        const level = pct >= 85 ? "bad" : pct >= 60 ? "warn" : "";
        const note = !state.fx && n(c.owedUsd) > 0 ? " (sin USD)" : "";
        return (
          <li key={c.id}>
            <button type="button" className="row" onClick={() => setDetailId(c.id)}>
              <div>
                <div className="row-title">{c.bank + (c.name ? " · " + c.name : "")}</div>
                <div className="row-meta">
                  {(limit > 0 ? "Límite " + money("ARS", limit) : "Sin límite cargado") +
                    (c.purchases.length ? " · " + c.purchases.length + (c.purchases.length === 1 ? " consumo" : " consumos") : "")}
                </div>
              </div>
              <div className="row-amt">
                <span className="line">{money("ARS", n(c.owedArs))}</span>
                {n(c.owedUsd) > 0 ? <span className="line">{money("USD", n(c.owedUsd))}</span> : null}
              </div>
              {limit > 0 ? (
                <div className={"row-extra usage " + level}>
                  <div className="track"><div className="fill" style={{ width: Math.min(100, pct) + "%" }} /></div>
                  <span className="label">{Math.round(pct) + "% del límite" + note}</span>
                </div>
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- Presupuesto mensual: un presupuesto por mes ---------- */
function Budget() {
  const { state, mutate, save, openForm, budgetSel, setBudgetSel, budgetNote, setBudgetNote } = useDash();
  const keys = Object.keys(state.budgets).sort();
  const sel = budgetSel && state.budgets[budgetSel] ? budgetSel : state.budgets[ym(0)] ? ym(0) : keys[keys.length - 1] ?? null;
  const items = sel ? state.budgets[sel] : [];

  const tot = { ars: 0, usd: 0 };
  for (const b of items) { if (b.currency === "USD") tot.usd += n(b.amount); else tot.ars += n(b.amount); }
  let text = "";
  if (items.length) {
    text = "Total del mes: " + bucketText(tot);
    const all = conv(tot, state.cur, state.fx);
    if (tot.ars !== 0 && tot.usd !== 0 && all != null) text += " · ≈ " + money(state.cur, all);
  }

  /* Crea el presupuesto del mes actual (o, si ya existe, del mes siguiente al último)
     copiando los costos del presupuesto anterior más reciente. */
  function newBudget() {
    const nowKey = ym(0);
    const target = !state.budgets[nowKey] ? nowKey : idxKey(monthIdx(keys[keys.length - 1])! + 1);
    const prev = keys.filter((k) => k < target).pop();
    const shiftDue = (due: string) => {
      const dt = parseDate(due);
      if (!dt) return "";
      const [y, m] = target.split("-").map(Number);
      return target + "-" + String(Math.min(dt.getDate(), new Date(y, m, 0).getDate())).padStart(2, "0");
    };
    const source = prev ? state.budgets[prev] : [];
    const copy = source.map((b) => ({ ...b, id: uid(), due: shiftDue(b.due), paid: "" }));
    const hadDates = source.some((b) => parseDate(b.due) || parseDate(b.paid));
    mutate((d) => { d.budgets[target] = copy; });
    setBudgetSel(target);
    setBudgetNote(prev
      ? "Presupuesto de " + keyLabel(target) + " creado con los costos de " + keyLabel(prev) + ". Puedes modificarlo." +
        (hadDates ? " Los vencimientos pasaron al nuevo mes y se quitaron las fechas de pago." : "")
      : "Presupuesto de " + keyLabel(target) + " creado sin costos. Agrega los tuyos.");
    save(() => act.createBudget(target, copy));
  }

  const sorted = [...items].sort((a, b) =>
    str(a.category).localeCompare(str(b.category), "es") || str(a.concept).localeCompare(str(b.concept), "es"));

  return (
    <section className="card wide" aria-labelledby="h-budget">
      <header className="card-head">
        <div><h3 id="h-budget">Presupuesto mensual</h3><p className="muted">{text}</p></div>
        <div className="budget-actions">
          <select aria-label="Mes del presupuesto" value={sel ?? ""} disabled={!keys.length}
            onChange={(e) => { if (state.budgets[e.target.value]) { setBudgetSel(e.target.value); setBudgetNote(""); } }}>
            {keys.length ? [...keys].reverse().map((k) => <option key={k} value={k}>{cap(keyLabel(k))}</option>)
              : <option value="">Sin presupuestos</option>}
          </select>
          <button className="btn" type="button" onClick={newBudget}>Nuevo presupuesto</button>
          <button className="btn btn-primary" type="button"
            onClick={(e) => { if (sel) setBudgetSel(sel); openForm({ kind: "budget", returnFocus: e.currentTarget }); }}>
            Agregar costo
          </button>
        </div>
      </header>
      <p className="muted note" role="status">{budgetNote}</p>
      <ul className="rows cols">
        {!keys.length ? <Empty>Aún no creaste ningún presupuesto. Usa Nuevo presupuesto para empezar.</Empty>
          : !items.length ? <Empty>Este presupuesto no tiene costos. Agrega el primero.</Empty>
          : sorted.map((b) => {
            const st = budgetStatus(b);
            const due = parseDate(b.due);
            const dueNote = st && st.cls === "ok" && due ? "Vencía el " + dayLabel(due) : null;
            return (
              <li key={b.id}>
                <button type="button" className="row"
                  onClick={(e) => { setBudgetSel(sel); openForm({ kind: "budget", id: b.id, returnFocus: e.currentTarget }); }}>
                  <div>
                    <div className="row-title">{b.concept}</div>
                    <div className="row-meta">
                      <span className="pill">{b.category || "Otros"}</span>
                      <span className={"pill" + (b.currency === "USD" ? " usd" : "")}>{b.currency}</span>
                      {st ? <span className={"pill " + st.cls}>{st.text}</span> : null}
                      {dueNote}
                    </div>
                  </div>
                  <div className="row-amt">{money(b.currency, n(b.amount))}</div>
                </button>
              </li>
            );
          })}
      </ul>
    </section>
  );
}

/* ---------- Detalle de tarjeta: consumos y cuotas ---------- */
function CardDetail() {
  const { state, detailId, setDetailId, openForm, form } = useDash();
  const card = state.cards.find((c) => c.id === detailId);
  const editRef = useRef<HTMLButtonElement>(null);
  const chartsRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (detailId && !card) setDetailId(null); }, [detailId, card, setDetailId]);
  useEffect(() => { if (card) editRef.current?.focus(); }, [card?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!card) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !form) setDetailId(null); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [card, form, setDetailId]);

  const now = nowIdx();
  const infos = card ? card.purchases.map((p) => ({ p, i: purchaseInfo(p, now) })) : [];
  let minS = Infinity, maxE = -Infinity;
  for (const { i } of infos) { minS = Math.min(minS, i.s); maxE = Math.max(maxE, i.s + i.cuotas - 1); }
  const lo = Math.min(Math.max(minS, now - 12), now);

  useLayoutEffect(() => {
    chartsRef.current?.querySelectorAll<HTMLElement>(".chart-scroll").forEach((sc) => {
      sc.scrollLeft = Math.max(0, (now - lo) * 58 - 40);
    });
  }, [card?.id, infos.length, lo, now]);

  if (!card) return null;

  const month = { ars: 0, usd: 0 }, pending = { ars: 0, usd: 0 };
  const series: Record<Cur, Record<number, number>> = { ARS: {}, USD: {} };
  for (const { i } of infos) {
    const k = i.cur === "USD" ? "usd" : "ars";
    if (i.status === "active") month[k] += i.each;
    pending[k] += i.pending;
    for (let j = 0; j < i.cuotas; j++) series[i.cur][i.s + j] = (series[i.cur][i.s + j] || 0) + i.each;
  }
  const hi = Math.max(Math.min(maxE, now + 36), now);
  const order = { active: 0, future: 1, done: 2 };
  const sorted = [...infos].sort((a, b) => order[a.i.status] - order[b.i.status] || b.i.s - a.i.s);

  return (
    <div className="modal detail">
      <div className="modal-backdrop" onClick={() => setDetailId(null)} />
      <section className="modal-card wide-card" role="dialog" aria-modal="true" aria-labelledby="detail-title">
        <header className="detail-head">
          <div>
            <h3 id="detail-title">{card.bank + (card.name ? " · " + card.name : "")}</h3>
            <p className="muted">{n(card.limit) > 0 ? "Límite " + money("ARS", n(card.limit)) : ""}</p>
          </div>
          <div className="detail-actions">
            <button ref={editRef} type="button" className="btn"
              onClick={(e) => openForm({ kind: "card", id: card.id, returnFocus: e.currentTarget })}>Editar tarjeta</button>
            <button type="button" className="btn" onClick={() => setDetailId(null)}>Cerrar</button>
          </div>
        </header>
        <div className="stat-grid">
          <div className="tile"><h3>A pagar este mes</h3><p className="big sm">{nz(month)}</p></div>
          <div className="tile"><h3>Pendiente de pago</h3><p className="big sm">{nz(pending)}</p></div>
        </div>
        <h4 className="sec">Evolución de las cuotas</h4>
        <div ref={chartsRef}>
          {!infos.length ? <p className="empty">Agrega consumos para ver cómo evolucionan tus pagos.</p> : (
            <>
              <ul className="chart-legend">
                {[["past", "Pagado"], ["now", "Este mes"], ["future", "Por pagar"]].map(([c, l]) => (
                  <li key={c}><span className={"sw " + c} />{l}</li>
                ))}
              </ul>
              {(["ARS", "USD"] as Cur[]).filter((c) => Object.keys(series[c]).length).map((c) => (
                <CuotasChart key={c} cur={c} series={series[c]} lo={lo} hi={hi} now={now} />
              ))}
            </>
          )}
        </div>
        <div className="card-head">
          <h4 className="sec">Consumos</h4>
          <button type="button" className="btn btn-primary"
            onClick={(e) => openForm({ kind: "purchase", parentId: card.id, returnFocus: e.currentTarget })}>Agregar consumo</button>
        </div>
        <ul className="rows">
          {sorted.length ? sorted.map(({ p, i }) => <PurchaseRow key={p.id} p={p} i={i} card={card} />)
            : <Empty>Aún no cargaste consumos de esta tarjeta.</Empty>}
        </ul>
      </section>
    </div>
  );
}

function CuotasChart({ cur, series, lo, hi, now }: { cur: Cur; series: Record<number, number>; lo: number; hi: number; now: number }) {
  const vals: number[] = [];
  for (let i = lo; i <= hi; i++) vals.push(series[i] || 0);
  const max = Math.max(...vals, 0);
  const word = cur === "USD" ? "dólares" : "pesos";
  return (
    <div className="chart-block">
      <h5>Cuotas por mes en {word}</h5>
      <div className="chart-scroll" role="img" aria-label={"Cuotas por mes en " + word}>
        <div className="chart">
          {vals.map((v, k) => {
            const idx = lo + k;
            const cls = idx < now ? "past" : idx === now ? "now" : "future";
            return (
              <div key={idx} className={"col " + cls + (v ? "" : " zero")} title={monthLabel(idx) + ": " + money(cur, v)}>
                <span className="val">{v ? compact.format(v) : ""}</span>
                <div className="bar-wrap">
                  <div className="bar" style={{ height: (max && v ? Math.max(3, (v / max) * 100) : 0) + "%" }} />
                </div>
                <span className="mon">{monthLabel(idx)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function PurchaseRow({ p, i, card }: { p: Purchase; i: PurchaseInfo; card: Card }) {
  const { openForm } = useDash();
  const label = i.cuotas === 1 ? "Pago único · " + monthLabel(i.s)
    : i.status === "active" ? "Cuota " + i.current + " de " + i.cuotas
    : i.status === "future" ? "Empieza en " + monthLabel(i.s)
    : "Finalizado";
  return (
    <li>
      <button type="button" className="row"
        onClick={(e) => openForm({ kind: "purchase", id: p.id, parentId: card.id, returnFocus: e.currentTarget })}>
        <div>
          <div className="row-title">{p.desc}</div>
          <div className="row-meta">
            <span className="pill">{label}</span>
            <span className={"pill" + (i.cur === "USD" ? " usd" : "")}>{i.cur}</span>
            {i.cuotas > 1 ? money(i.cur, i.each) + " por cuota" : null}
          </div>
        </div>
        <div className="row-amt">{money(i.cur, i.total)}</div>
        {i.cuotas > 1 ? (
          <div className="row-extra usage prog">
            <div className="track"><div className="fill" style={{ width: (i.paidBefore / i.cuotas) * 100 + "%" }} /></div>
            <span className="label">{i.paidBefore + " de " + i.cuotas + " pagadas"}</span>
          </div>
        ) : null}
      </button>
    </li>
  );
}
