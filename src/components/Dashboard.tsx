"use client";

import { useEffect, useState } from "react";
import type { SessionUser, State } from "@/lib/types";
import { Ajustes, ThemeApplier } from "./Ajustes";
import { Enfoque } from "./Enfoque";
import { Finanzas } from "./Finanzas";
import { EntitiesDatalist, FormModal } from "./FormModal";
import { Lista } from "./Lista";
import { DashProvider } from "./store";
import { Sueldo } from "./Sueldo";

type View = "home" | "finanzas" | "sueldo" | "lista" | "enfoque" | "ajustes";
const VIEWS: View[] = ["home", "finanzas", "sueldo", "lista", "enfoque", "ajustes"];
const hashFor = (v: View) => (v === "home" ? "inicio" : v);
const viewFromHash = (): View => {
  const k = window.location.hash.slice(1);
  return (VIEWS as string[]).includes(k) ? (k as View) : "home";
};

export function Dashboard({ initial, user, signOutAction }: { initial: State; user: SessionUser; signOutAction: () => Promise<void> }) {
  const [view, setView] = useState<View>("home");

  useEffect(() => {
    setView(viewFromHash());
    const onHash = () => setView(viewFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const go = (v: View) => {
    setView(v);
    if (window.location.hash !== "#" + hashFor(v)) window.location.hash = hashFor(v);
  };

  const name = user.name || user.email;

  return (
    <DashProvider initial={initial}>
      <ThemeApplier />
      <div className="app">
        <header className="topbar">
          <h1>Mi dashboard</h1>
          <div className="user">
            <div className="avatar">
              {user.image
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={user.image} alt="" referrerPolicy="no-referrer" />
                : name.charAt(0).toUpperCase()}
            </div>
            <span className="name">{name}</span>
            <form action={signOutAction}><button className="btn" type="submit">Salir</button></form>
          </div>
        </header>

        {/* Las vistas quedan montadas (ocultas) para que el pomodoro siga corriendo al cambiar de sección. */}
        <main>
          <section aria-label="Inicio" hidden={view !== "home"} />
          <div hidden={view !== "finanzas"}><Finanzas /></div>
          <div hidden={view !== "sueldo"}><Sueldo /></div>
          <div hidden={view !== "ajustes"}><Ajustes /></div>
          <div hidden={view !== "enfoque"}><Enfoque /></div>
          <div hidden={view !== "lista"}><Lista /></div>
        </main>
      </div>

      <nav className="dock" aria-label="Dock">
        <DockItem view="home" cur={view} go={go} label="Inicio">
          <path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" />
        </DockItem>
        <button className="dock-item" type="button" aria-label="Panel">
          <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
        </button>
        <button className="dock-item" type="button" aria-label="Calendario">
          <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" /></svg>
        </button>
        <DockItem view="finanzas" cur={view} go={go} label="Finanzas">
          <rect x="3" y="6" width="18" height="14" rx="2.5" /><path d="M3 10h18" /><path d="M16.5 15h1.5" />
        </DockItem>
        <DockItem view="sueldo" cur={view} go={go} label="Sueldo">
          <rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.8" /><path d="M6 9.5h.01M18 14.5h.01" />
        </DockItem>
        <DockItem view="lista" cur={view} go={go} label="Compras y deseos">
          <path d="M5 8h14l-1 12H6L5 8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" />
        </DockItem>
        <DockItem view="enfoque" cur={view} go={go} label="Enfoque">
          <circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" fill="currentColor" />
        </DockItem>
        <DockItem view="ajustes" cur={view} go={go} label="Ajustes">
          <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
        </DockItem>
      </nav>

      <FormModal />
      <EntitiesDatalist />
    </DashProvider>
  );
}

function DockItem({ view, cur, go, label, children }: {
  view: View; cur: View; go: (v: View) => void; label: string; children: React.ReactNode;
}) {
  return (
    <button className="dock-item" type="button" aria-label={label} title={label}
      aria-current={view === cur ? "true" : undefined} onClick={() => go(view)}>
      <svg viewBox="0 0 24 24">{children}</svg>
    </button>
  );
}
