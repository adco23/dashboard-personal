"use client";

import { useEffect, useRef } from "react";
import * as act from "@/app/actions";
import { applyTheme } from "@/lib/calc";
import type { Theme } from "@/lib/types";
import { SaveStatusText, useDash } from "./store";

const ACCENTS: [string, string][] = [["#7c5ce6", "Violeta"], ["#d6457a", "Rosa"], ["#e0702f", "Naranja"], ["#1f9d78", "Verde"], ["#0e8fb3", "Turquesa"]];
const BGS: [string, string][] = [["#ece6f7", "Lavanda"], ["#e2f3ee", "Menta"], ["#f9eadd", "Durazno"], ["#f8e4ec", "Rosado"], ["#dff0f7", "Celeste"]];

/** Aplica el tema guardado en la cuenta en cualquier vista. */
export function ThemeApplier() {
  const { state } = useDash();
  useEffect(() => { applyTheme(state.theme); }, [state.theme]);
  return null;
}

export function Ajustes() {
  const { state, mutate, save } = useDash();
  const theme = state.theme;
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setTheme = (patch: Partial<Theme>, delay = 0) => {
    mutate((d) => { d.theme = { ...d.theme, ...patch }; });
    const payload = {
      ...(patch.accent !== undefined ? { themeAccent: patch.accent } : {}),
      ...(patch.bg !== undefined ? { themeBg: patch.bg } : {}),
    };
    if (debounce.current) clearTimeout(debounce.current);
    if (delay) debounce.current = setTimeout(() => save(() => act.updateSettings(payload)), delay);
    else save(() => act.updateSettings(payload));
  };

  const swatches = (k: keyof Theme, list: [string, string][], defColor: string | null) => (
    <>
      <button type="button" className={"swatch" + (k === "bg" ? " auto" : "")} style={defColor ? { background: defColor } : undefined}
        title="Predeterminado" aria-label="Predeterminado" aria-pressed={!theme[k]} onClick={() => setTheme({ [k]: null })} />
      {list.map(([c, name]) => (
        <button key={c} type="button" className="swatch" style={{ background: c }} title={name} aria-label={name}
          aria-pressed={theme[k] === c} onClick={() => setTheme({ [k]: c })} />
      ))}
      <label className="custom-color">
        <input type="color" aria-label="Elegir otro color" value={theme[k] || (k === "accent" ? "#4f6bed" : "#e1e7f6")}
          onChange={(e) => setTheme({ [k]: e.target.value.toLowerCase() }, 600)} />
        Otro color
      </label>
    </>
  );

  return (
    <section aria-labelledby="set-title">
      <div className="view-head">
        <div>
          <h2 id="set-title">Ajustes</h2>
          <p className="muted">Personalizá los colores. Se guardan en tu cuenta y se ven igual en todos tus dispositivos.</p>
          <SaveStatusText />
        </div>
        <div className="controls">
          <button className="btn" type="button" onClick={() => setTheme({ accent: null, bg: null })}>Restablecer colores</button>
        </div>
      </div>
      <div className="settings">
        <section className="card" aria-label="Colores">
          <div className="opt-group">
            <h4>Color principal</h4>
            <p className="muted">Botones, ítem activo del dock, tarjeta destacada y gráficos.</p>
            <div className="swatches" role="group" aria-label="Color principal">{swatches("accent", ACCENTS, "#4f6bed")}</div>
          </div>
          <div className="opt-group">
            <h4>Color de fondo</h4>
            <p className="muted">Define el tono del fondo y de los destellos detrás del vidrio.</p>
            <div className="swatches" role="group" aria-label="Color de fondo">{swatches("bg", BGS, null)}</div>
          </div>
          <div className="opt-group">
            <h4>Vista previa</h4>
            <div className="preview">
              <button className="btn btn-primary" type="button" tabIndex={-1}>Botón principal</button>
              <span className="pill usd">US$ 100,00</span>
              <button className="btn" type="button" tabIndex={-1}>Botón secundario</button>
            </div>
          </div>
        </section>
      </div>
    </section>
  );
}
