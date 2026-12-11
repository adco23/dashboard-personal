"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as act from "@/app/actions";
import { localDay, uid } from "@/lib/calc";
import type { PomoCfg, Status, Task } from "@/lib/types";
import { useDash } from "./store";

const ST_LABEL: Record<Status, string> = { todo: "Pendiente", doing: "En curso", done: "Listo" };
const ST_NEXT: Record<Status, Status> = { todo: "doing", doing: "done", done: "todo" };
const ST_ORDER: Record<Status, number> = { doing: 0, todo: 1, done: 2 };
type Mode = "work" | "short" | "long";
const MODE_LABEL: Record<Mode, string> = { work: "Foco", short: "Descanso corto", long: "Descanso largo" };
const CFG_KEY: Record<keyof PomoCfg, "pomoWork" | "pomoShort" | "pomoLong" | "pomoEvery"> =
  { work: "pomoWork", short: "pomoShort", long: "pomoLong", every: "pomoEvery" };
const CFG_LIM: Record<keyof PomoCfg, [number, number]> = { work: [1, 180], short: [1, 60], long: [1, 90], every: [2, 12] };
const RING_LEN = 2 * Math.PI * 90;
const fmtTime = (ms: number) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
};

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [0, 0.28, 0.56].forEach((d) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
      const t0 = ctx.currentTime + d;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      o.start(t0); o.stop(t0 + 0.25);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch { /* sin audio */ }
}

const TrashIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </svg>
);
const StIcon = ({ st }: { st: Status }) => <i className="st-ic" data-st={st} />;

export function Enfoque() {
  const { state, mutate, save } = useDash();
  const f = state.focus;
  const cfg = f.cfg;

  /* ---------- Pomodoro ---------- */
  const [mode, setModeState] = useState<Mode>("work");
  const [total, setTotal] = useState(cfg.work * 60000);
  const [left, setLeft] = useState(cfg.work * 60000);
  const [running, setRunning] = useState(false);
  const [doneCount, setDoneCount] = useState(0);
  const [taskId, setTaskId] = useState("");
  const endAt = useRef(0);
  const live = useRef({ mode, doneCount, taskId, cfg });
  live.current = { mode, doneCount, taskId, cfg };

  const modeMs = useCallback((m: Mode) => live.current.cfg[m] * 60000, []);

  const setMode = useCallback((m: Mode) => {
    setRunning(false);
    setModeState(m);
    setTotal(modeMs(m));
    setLeft(modeMs(m));
  }, [modeMs]);

  const nextMode = useCallback((): Mode => {
    const { mode: m, doneCount: d, cfg: c } = live.current;
    if (m === "work") return d > 0 && d % c.every === 0 ? "long" : "short";
    return "work";
  }, []);

  const finish = useCallback(() => {
    setRunning(false);
    beep();
    const { mode: m, taskId: tId } = live.current;
    if (m === "work") {
      live.current.doneCount += 1;
      setDoneCount((d) => d + 1);
      const day = localDay();
      mutate((d) => {
        if (d.focus.today.date !== day) d.focus.today = { date: day, count: 0 };
        d.focus.today.count += 1;
        const t = d.focus.tasks.find((x) => x.id === tId);
        if (t) t.pomos += 1;
      });
      save(() => act.completePomodoro(tId || null, day));
    }
    setMode(nextMode());
  }, [mutate, save, setMode, nextMode]);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const l = Math.max(0, endAt.current - Date.now());
      setLeft(l);
      if (l <= 0) finish();
    };
    const timer = setInterval(tick, 250);
    const onVis = () => { if (!document.hidden) tick(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVis); };
  }, [running, finish]);

  useEffect(() => {
    document.title = running ? fmtTime(left) + " · " + MODE_LABEL[mode] : "Mi dashboard";
  }, [running, left, mode]);

  // Si cambian las duraciones y el temporizador está en reposo, se actualiza.
  useEffect(() => {
    if (!running && left === total) { setTotal(cfg[mode] * 60000); setLeft(cfg[mode] * 60000); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.work, cfg.short, cfg.long, mode]);

  const start = () => {
    const l = left <= 0 ? total : left;
    endAt.current = Date.now() + l;
    setLeft(l);
    setRunning(true);
  };
  const pause = () => { setLeft(Math.max(0, endAt.current - Date.now())); setRunning(false); };

  const openTasks = f.tasks.filter((t) => t.status !== "done").sort((a, b) => ST_ORDER[a.status] - ST_ORDER[b.status]);
  useEffect(() => {
    if (!openTasks.some((t) => t.id === taskId)) setTaskId(openTasks.length ? openTasks[0].id : "");
  }, [openTasks, taskId]);

  const setCfg = (k: keyof PomoCfg, el: HTMLInputElement) => {
    const [lo, hi] = CFG_LIM[k];
    const v = Math.round(Number(el.value));
    if (Number.isFinite(v) && v >= lo && v <= hi && v !== cfg[k]) {
      mutate((d) => { d.focus.cfg[k] = v; });
      save(() => act.updateSettings({ [CFG_KEY[k]]: v }));
    } else el.value = String(cfg[k]);
  };

  const today = f.today.date === localDay() ? f.today.count : 0;
  const inCycle = doneCount % cfg.every;
  const frac = total ? left / total : 0;

  /* ---------- Tareas ---------- */
  const [newTitle, setNewTitle] = useState("");
  const [subsOpen, setSubsOpen] = useState<Set<string>>(new Set());
  const [armed, setArmed] = useState<string | null>(null);
  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const arm = (id: string) => {
    if (armed === id) { setArmed(null); return true; }
    setArmed(id);
    if (armTimer.current) clearTimeout(armTimer.current);
    armTimer.current = setTimeout(() => setArmed((a) => (a === id ? null : a)), 3000);
    return false;
  };

  const persistTask = (t: Task) => save(() => act.saveTask({ id: t.id, title: t.title, status: t.status, pomos: t.pomos }));

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim().slice(0, 140);
    if (!title) return;
    const t: Task = { id: uid(), title, status: "todo", pomos: 0, subs: [] };
    mutate((d) => { d.focus.tasks.push(t); });
    persistTask(t);
    setNewTitle("");
  };

  const updateTask = (id: string, patch: Partial<Pick<Task, "title" | "status">>) => {
    const cur = f.tasks.find((x) => x.id === id);
    if (!cur) return;
    const next = { ...cur, ...patch };
    mutate((d) => { const t = d.focus.tasks.find((x) => x.id === id); if (t) Object.assign(t, patch); });
    persistTask(next);
    if (patch.status === "doing") setTaskId(id);
  };

  const removeTask = (id: string) => {
    if (!arm(id)) return;
    mutate((d) => { d.focus.tasks = d.focus.tasks.filter((x) => x.id !== id); });
    setSubsOpen((s) => { const n = new Set(s); n.delete(id); return n; });
    save(() => act.deleteTask(id));
  };

  const saveSub = (taskId: string, sub: { id: string; title: string; status: Status }, isNew = false) => {
    mutate((d) => {
      const t = d.focus.tasks.find((x) => x.id === taskId);
      if (!t) return;
      if (isNew) t.subs.push(sub); else { const s = t.subs.find((x) => x.id === sub.id); if (s) Object.assign(s, sub); }
    });
    save(() => act.saveSubtask(taskId, sub));
  };

  const removeSub = (taskId: string, subId: string) => {
    if (!arm(subId)) return;
    mutate((d) => { const t = d.focus.tasks.find((x) => x.id === taskId); if (t) t.subs = t.subs.filter((x) => x.id !== subId); });
    save(() => act.deleteSubtask(subId));
  };

  const sorted = f.tasks.map((t, i) => [t, i] as const)
    .sort((a, b) => ST_ORDER[a[0].status] - ST_ORDER[b[0].status] || a[1] - b[1]).map((x) => x[0]);
  const count = (st: Status) => f.tasks.filter((t) => t.status === st).length;

  return (
    <section aria-labelledby="foc-title">
      <div className="view-head">
        <div>
          <h2 id="foc-title">Enfoque</h2>
          <p className="muted">Elegí una tarea y trabajá con intervalos de foco y descanso.</p>
        </div>
      </div>
      <div className="focus-grid">
        <section className="card timer-card" aria-label="Pomodoro">
          <div className="seg" role="group" aria-label="Tipo de intervalo">
            {(["work", "short", "long"] as Mode[]).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{MODE_LABEL[m]}</button>
            ))}
          </div>
          <div className={"ring" + (mode !== "work" ? " brk" : "")}>
            <svg viewBox="0 0 200 200" aria-hidden="true">
              <circle className="ring-bg" cx="100" cy="100" r="90" />
              <circle className="ring-fg" cx="100" cy="100" r="90" transform="rotate(-90 100 100)"
                style={{ strokeDasharray: RING_LEN.toFixed(1), strokeDashoffset: (RING_LEN * (1 - frac)).toFixed(1) }} />
            </svg>
            <div className="ring-txt">
              <span className="time" role="timer" aria-live="off">{fmtTime(left)}</span>
              <span className="muted">{MODE_LABEL[mode] + (running ? "" : left < total ? " · en pausa" : "")}</span>
            </div>
          </div>
          <div className="dots" aria-hidden="true">
            {Array.from({ length: cfg.every }, (_, i) => <i key={i} className={i < inCycle ? "on" : ""} />)}
          </div>
          <p className="muted center">{today === 1 ? "1 pomodoro completado hoy" : today + " pomodoros completados hoy"}</p>
          <div className="timer-actions">
            <button className="btn btn-primary" type="button" onClick={running ? pause : start}>
              {running ? "Pausar" : left < total ? "Continuar" : "Iniciar"}
            </button>
            <button className="btn" type="button" onClick={() => { setRunning(false); setLeft(total); }}>Reiniciar</button>
            <button className="btn" type="button" onClick={() => setMode(nextMode())}>Saltar</button>
          </div>
          <label className="fx task-pick" htmlFor="pomo-task"><span>Trabajando en</span>
            <select id="pomo-task" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
              <option value="">Sin tarea</option>
              {openTasks.map((t) => <option key={t.id} value={t.id}>{t.title || "(sin título)"}</option>)}
            </select>
          </label>
          <details className="cfg">
            <summary>Duraciones</summary>
            <div className="cfg-grid">
              {([["work", "Foco (min)"], ["short", "Descanso corto"], ["long", "Descanso largo"], ["every", "Descanso largo cada"]] as [keyof PomoCfg, string][])
                .map(([k, label]) => (
                  <label key={k}>{label}
                    <input type="number" inputMode="numeric" min={CFG_LIM[k][0]} max={CFG_LIM[k][1]} step="1"
                      defaultValue={cfg[k]} key={cfg[k]} onBlur={(e) => setCfg(k, e.currentTarget)}
                      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
                  </label>
                ))}
            </div>
          </details>
        </section>

        <section className="card tasks-card" aria-label="Tareas">
          <div className="card-head">
            <div>
              <h3>Tareas</h3>
              <p className="muted">{f.tasks.length
                ? count("todo") + " pendientes · " + count("doing") + " en curso · " + count("done") + " listas"
                : "Todavía no hay tareas"}</p>
            </div>
          </div>
          <form className="task-form" autoComplete="off" onSubmit={addTask}>
            <input type="text" maxLength={140} placeholder="Nueva tarea…" aria-label="Nueva tarea"
              value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
            <button className="btn btn-primary" type="submit">Agregar</button>
          </form>
          <p className="muted st-legend" aria-hidden="true">
            <span><StIcon st="todo" /> Pendiente</span>
            <span><StIcon st="doing" /> En curso</span>
            <span><StIcon st="done" /> Listo</span>
          </p>
          <ul className="tasks">
            {!sorted.length ? <li className="muted tasks-empty">Agregá tu primera tarea para empezar.</li> : sorted.map((t) => {
              const open = subsOpen.has(t.id);
              const doneSubs = t.subs.filter((x) => x.status === "done").length;
              return (
                <li key={t.id} className={"task " + t.status}>
                  <div className="task-row">
                    <button type="button" className="st-btn"
                      title={ST_LABEL[t.status] + " — tocá para cambiar a " + ST_LABEL[ST_NEXT[t.status]].toLowerCase()}
                      aria-label={"Estado: " + ST_LABEL[t.status] + ". Cambiar a " + ST_LABEL[ST_NEXT[t.status]]}
                      onClick={() => updateTask(t.id, { status: ST_NEXT[t.status] })}>
                      <StIcon st={t.status} />
                    </button>
                    <TitleInput className="task-title" value={t.title} label="Título de la tarea"
                      onCommit={(v) => updateTask(t.id, { title: v })} />
                    <span className="task-pomos" title={t.pomos ? t.pomos + " pomodoros" : ""}>{t.pomos ? "🍅 " + t.pomos : ""}</span>
                    <button type="button" className="sub-toggle" aria-expanded={open} title="Subtareas"
                      aria-label={t.subs.length ? "Subtareas: " + doneSubs + " de " + t.subs.length + " listas" : "Subtareas"}
                      onClick={() => setSubsOpen((s) => { const n = new Set(s); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); return n; })}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
                      {t.subs.length ? doneSubs + "/" + t.subs.length : ""}
                    </button>
                    <button type="button" className={"del-btn" + (armed === t.id ? " armed" : "")} aria-label="Eliminar tarea"
                      onClick={() => removeTask(t.id)}>
                      {armed === t.id ? "¿Eliminar?" : <TrashIcon />}
                    </button>
                  </div>
                  {t.subs.length ? (
                    <div className="mini-bar" aria-hidden="true"><i style={{ width: Math.round((doneSubs / t.subs.length) * 100) + "%" }} /></div>
                  ) : null}
                  {open ? (
                    <ul className="subs">
                      {t.subs.map((x) => (
                        <li key={x.id} className={"subtask " + x.status}>
                          <button type="button" className="st-btn"
                            title={ST_LABEL[x.status] + " — tocá para cambiar a " + ST_LABEL[ST_NEXT[x.status]].toLowerCase()}
                            aria-label={"Estado de la subtarea: " + ST_LABEL[x.status] + ". Cambiar a " + ST_LABEL[ST_NEXT[x.status]]}
                            onClick={() => saveSub(t.id, { ...x, status: ST_NEXT[x.status] })}>
                            <StIcon st={x.status} />
                          </button>
                          <TitleInput className="sub-title" value={x.title} label="Título de la subtarea"
                            onCommit={(v) => saveSub(t.id, { ...x, title: v })} />
                          <button type="button" className={"del-btn" + (armed === x.id ? " armed" : "")} aria-label="Eliminar subtarea"
                            onClick={() => removeSub(t.id, x.id)}>
                            {armed === x.id ? "¿Eliminar?" : <TrashIcon />}
                          </button>
                        </li>
                      ))}
                      <li><SubForm autoFocus={!t.subs.length} onAdd={(title) => saveSub(t.id, { id: uid(), title, status: "todo" }, true)} /></li>
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </section>
  );
}

/** Título editable en el lugar: guarda al salir del campo o con Enter. */
function TitleInput({ value, label, className, onCommit }: { value: string; label: string; className: string; onCommit: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const commit = () => {
    const t = v.trim().slice(0, 140);
    if (t && t !== value) onCommit(t); else setV(value);
  };
  return (
    <input type="text" className={className} maxLength={140} aria-label={label} value={v}
      onChange={(e) => setV(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
  );
}

function SubForm({ onAdd, autoFocus }: { onAdd: (title: string) => void; autoFocus: boolean }) {
  const [v, setV] = useState("");
  return (
    <form className="sub-form" autoComplete="off"
      onSubmit={(e) => { e.preventDefault(); const t = v.trim().slice(0, 140); if (t) { onAdd(t); setV(""); } }}>
      <input type="text" maxLength={140} placeholder="Nueva subtarea…" aria-label="Nueva subtarea" autoFocus={autoFocus}
        value={v} onChange={(e) => setV(e.target.value)} />
      <button className="btn" type="submit">Agregar</button>
    </form>
  );
}
