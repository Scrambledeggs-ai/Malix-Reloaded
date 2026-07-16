/*
 * Primitivas HUD del design system JARVIS v2 — portadas del prototipo
 * (design-handoff-jarvis/motor-agentico-v2-jarvis.html):
 *
 *   <HudCard>    .card — panel glass con acento izquierdo + corner bracket
 *   <Metric>     .metric — fila k/v con el valor en Orbitron
 *   <HudBar>     .bar — barra de progreso verde→dorado
 *   <DHead/DSub> .d-head/.d-sub — encabezados de panel de detalle
 *   <HudTag>     .tag — micro-label mono uppercase
 *   <HudCmd>     .cmd — comando copiable estilo terminal
 *
 * Regla transversal: estas primitivas NO deciden datos — reciben lo que el
 * caller ya gateó (cero números inventados aguas arriba de acá).
 */
import { useState, type CSSProperties, type ReactNode } from "react";

type Accent = "gold" | "pink" | "orange" | "blue" | "yellow" | "green";

const ACCENT_VAR: Record<Accent, string> = {
  gold: "var(--gold)",
  pink: "var(--hud-pink)",
  orange: "var(--hud-orange)",
  blue: "var(--hud-blue)",
  yellow: "var(--gold-hi)",
  green: "var(--ok)",
};

export function accentColor(accent: Accent): string {
  return ACCENT_VAR[accent];
}

/* .card del handoff: fondo rgba(22,17,4,.5), borde dorado 20%, barra de
   acento izquierda de 3px, corner bracket sup-der, hover lift + glow. */
export function HudCard({
  accent = "gold",
  className = "",
  style,
  children,
  interactive = true,
}: {
  accent?: Accent;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  interactive?: boolean;
}) {
  return (
    <div
      className={`j-card-corner relative overflow-hidden rounded-[10px] border px-3.5 py-3 backdrop-blur-[3px] ${
        interactive
          ? "transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-gold hover:shadow-[0_6px_24px_rgba(245,179,1,0.14)]"
          : ""
      } ${className}`}
      style={{
        background: "var(--hud-panel)",
        borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
        ...style,
      }}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ background: ACCENT_VAR[accent] }}
      />
      {children}
    </div>
  );
}

/* .tag — micro-label mono */
export function HudTag({
  children,
  color,
  className = "",
}: {
  children: ReactNode;
  color?: string;
  className?: string;
}) {
  return (
    <span
      className={`font-mono text-[9px] uppercase tracking-[0.2em] ${className}`}
      style={{ color: color ?? "var(--muted-foreground)" }}
    >
      {children}
    </span>
  );
}

/* .metric — fila clave/valor con borde inferior HUD */
export function Metric({
  k,
  v,
  tone,
  title,
}: {
  k: ReactNode;
  v: ReactNode;
  tone?: "gold" | "green" | "orange" | "pink" | "red";
  title?: string;
}) {
  const color =
    tone === "gold"
      ? "var(--gold)"
      : tone === "green"
        ? "var(--ok)"
        : tone === "orange"
          ? "var(--hud-orange)"
          : tone === "pink"
            ? "var(--hud-pink)"
            : tone === "red"
              ? "var(--destructive)"
              : "var(--foreground)";
  return (
    <div
      className="flex items-baseline justify-between border-b py-2"
      style={{ borderColor: "var(--line)" }}
      title={title}
    >
      <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
        {k}
      </span>
      <span className="font-display text-lg font-bold tabular-nums" style={{ color }}>
        {v}
      </span>
    </div>
  );
}

/* .bar — progreso verde→dorado. pct ya viene clampeado por el caller. */
export function HudBar({ pct, label }: { pct: number; label?: string }) {
  const width = Math.max(0, Math.min(100, pct));
  return (
    <div
      className="mt-1.5 mb-1 h-[5px] overflow-hidden rounded-[3px] bg-white/10"
      role="progressbar"
      aria-valuenow={Math.round(width)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <i
        className="block h-full"
        style={{
          width: `${width}%`,
          background: "linear-gradient(90deg, var(--ok), var(--gold))",
        }}
      />
    </div>
  );
}

/* .d-head + .d-sub — encabezado de panel de detalle */
export function DHead({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="mb-1 font-display text-[13px] font-bold uppercase tracking-[0.15em] text-gold">
      {icon ? <span className="mr-1.5">{icon}</span> : null}
      {children}
    </div>
  );
}

export function DSub({ children }: { children: ReactNode }) {
  return (
    <div className="mb-4 font-mono text-[10px] tracking-wider text-muted-foreground">
      {children}
    </div>
  );
}

/* .cmd — comando copiable. Click = clipboard + feedback breve. */
export function HudCmd({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(command).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        });
      }}
      title="Copiar al portapapeles"
      className="mt-2 block w-full cursor-pointer overflow-hidden rounded-[5px] border px-2 py-1.5 text-left font-mono text-[10.5px] text-ellipsis whitespace-nowrap text-gold-hi transition-colors hover:border-gold"
      style={{
        background: "color-mix(in oklab, var(--gold) 7%, transparent)",
        borderColor: "var(--line)",
      }}
    >
      {copied ? "✓ Copiado — pégalo en tu terminal" : command}
    </button>
  );
}

/* Esquinas HUD grandes de un contenedor (handoff .corners) — marco de 8
   trazos dorados en las 4 esquinas de un panel/stage. */
export function StageCorners({ className = "" }: { className?: string }) {
  const corner = "rgba(245,179,1,0.6)";
  return (
    <div className={`pointer-events-none absolute inset-0 z-[4] ${className}`}>
      <span
        aria-hidden
        className="absolute top-0 left-0 h-4 w-4 border-t-[1.5px] border-l-[1.5px]"
        style={{ borderColor: corner }}
      />
      <span
        aria-hidden
        className="absolute top-0 right-0 h-4 w-4 border-t-[1.5px] border-r-[1.5px]"
        style={{ borderColor: corner }}
      />
      <span
        aria-hidden
        className="absolute bottom-0 left-0 h-4 w-4 border-b-[1.5px] border-l-[1.5px]"
        style={{ borderColor: corner }}
      />
      <span
        aria-hidden
        className="absolute right-0 bottom-0 h-4 w-4 border-r-[1.5px] border-b-[1.5px]"
        style={{ borderColor: corner }}
      />
    </div>
  );
}
