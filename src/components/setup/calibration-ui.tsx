/*
 * Primitivas visuales del wizard v2 "Calibración del núcleo" (JARVIS).
 *
 * Piezas PURAMENTE presentacionales del rediseño del setup: checklist de
 * arranque lateral (vertical + chips), backdrop del reactor, registro de
 * escaneo, tipografía HUD y controles (toggle, inputs de credencial). Cero
 * lógica de datos acá — setup.tsx decide QUÉ se muestra; estos solo pintan.
 *
 * Reglas heredadas del design system (src/components/jarvis/):
 *  - negro #050505 + dorado var(--gold)/var(--gold-hi) + crema + verde
 *    var(--ok) SOLO para estados positivos.
 *  - Orbitron (font-display) para display, Rajdhani (default) para UI,
 *    JetBrains Mono (font-mono) para data/labels técnicos.
 *  - Animaciones decorativas via clases j-* (styles.css) que ya respetan
 *    prefers-reduced-motion.
 */
import { useState, type CSSProperties, type ReactNode } from "react";
import { Eye, EyeOff, ArrowRight, Check } from "lucide-react";

/* Botón primario dorado — texto oscuro sobre dorado (handoff .dbtn.go). */
export const GOLD_BTN_STYLE: CSSProperties = {
  background: "linear-gradient(180deg, var(--gold-hi), var(--gold))",
  color: "#1a1304",
  boxShadow: "0 10px 28px -10px rgba(245,179,1,0.65), inset 0 1px 0 rgba(255,255,255,0.35)",
};

/* ---------- BootChecklist — checklist lateral de fases (secuencia de arranque) ---------- */
//
// Reemplaza la pista horizontal del stepper por una columna vertical estilo
// boot de nave: cada fase con nodo (○ pendiente / ● activa con pulso dorado /
// ✓ completada en verde), línea conectora que se va "encendiendo", label mono
// "0N LABEL" + subtítulo. Las fases YA VISITADAS son clickeables — el salto
// usa la misma navegación por estado del wizard (setStep), nunca navega.
// La semántica "Paso N de 7 · título" del contrato vive en los aria-labels.

export interface BootPhase {
  /** número mono de dos dígitos, ej. "01" */
  code: string;
  /** label corto uppercase del riel, ej. "IDENTIDAD" */
  label: string;
  /** subtítulo pequeño bajo el label */
  sub: string;
}

function phaseState(step: number, current: number, maxVisited: number) {
  const done = step < current;
  const active = step === current;
  const clickable = step <= maxVisited && !active;
  return { done, active, clickable };
}

export function BootChecklist({
  phases,
  current,
  maxVisited,
  onSelect,
}: {
  phases: BootPhase[];
  /** índice interno del wizard: 1..phases.length (0 = Welcome, no se llama) */
  current: number;
  /** fase más lejana ya visitada — el click solo salta hasta acá */
  maxVisited: number;
  onSelect: (step: number) => void;
}) {
  return (
    <nav aria-label={`Secuencia de arranque · fase ${current} de ${phases.length}`}>
      <div className="mb-5 flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.26em] text-muted-foreground">
        <span
          aria-hidden
          className="h-1 w-1 shrink-0 rounded-full"
          style={{ background: "var(--gold)", boxShadow: "0 0 6px var(--gold)" }}
        />
        Secuencia de arranque
      </div>
      <ol className="m-0 list-none p-0">
        {phases.map((p, i) => {
          const step = i + 1;
          const { done, active, clickable } = phaseState(step, current, maxVisited);
          const last = i === phases.length - 1;
          return (
            <li key={p.code} className="relative m-0 p-0">
              {/* Línea conectora hacia la fase siguiente — se enciende al avanzar */}
              {!last && (
                <span
                  aria-hidden
                  className="absolute top-[22px] bottom-0 left-[9px] w-px transition-colors"
                  style={{
                    background: done
                      ? "linear-gradient(180deg, var(--ok), color-mix(in oklab, var(--gold) 70%, transparent))"
                      : active
                        ? "linear-gradient(180deg, var(--gold), rgba(255,255,255,0.08))"
                        : "rgba(255,255,255,0.08)",
                  }}
                />
              )}
              <button
                type="button"
                onClick={() => {
                  if (clickable) onSelect(step);
                }}
                disabled={!clickable && !active}
                aria-current={active ? "step" : undefined}
                aria-label={`Paso ${step} de ${phases.length} · ${p.label}`}
                className={`group flex w-full items-start gap-3 text-left ${
                  last ? "" : "pb-6"
                } ${clickable ? "cursor-pointer" : active ? "cursor-default" : "cursor-not-allowed"}`}
              >
                {/* Nodo */}
                <span
                  className="relative z-[1] mt-px grid h-[19px] w-[19px] shrink-0 place-items-center rounded-full border transition-all"
                  style={{
                    borderColor: done
                      ? "color-mix(in oklab, var(--ok) 70%, transparent)"
                      : active
                        ? "var(--gold)"
                        : "rgba(255,255,255,0.16)",
                    background: done
                      ? "color-mix(in oklab, var(--ok) 12%, transparent)"
                      : active
                        ? "color-mix(in oklab, var(--gold) 10%, transparent)"
                        : "rgba(5,5,5,0.5)",
                    boxShadow: active ? "0 0 14px rgba(245,179,1,0.45)" : undefined,
                  }}
                >
                  {done ? (
                    <Check
                      className="h-2.5 w-2.5"
                      strokeWidth={3.5}
                      style={{ color: "var(--ok)" }}
                    />
                  ) : active ? (
                    <span
                      className="j-pulse h-[7px] w-[7px] rounded-full"
                      style={{ background: "var(--gold)", boxShadow: "0 0 8px var(--gold)" }}
                    />
                  ) : null}
                </span>
                {/* Label + subtítulo */}
                <span className="flex min-w-0 flex-col">
                  <span
                    className={`font-mono text-[10px] tracking-[0.22em] uppercase transition-colors ${
                      active
                        ? "text-gold"
                        : done
                          ? "text-foreground/85"
                          : "text-muted-foreground/60"
                    } ${clickable ? "group-hover:text-foreground" : ""}`}
                  >
                    {p.code} {p.label}
                  </span>
                  <span
                    className={`mt-0.5 text-[10.5px] leading-snug ${
                      active ? "text-muted-foreground" : "text-muted-foreground/55"
                    }`}
                  >
                    {p.sub}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* ---------- BootChecklistChips — variante horizontal (<md) ---------- */
//
// La misma semántica del checklist, colapsada a chips scrolleables para
// pantallas chicas. Estados idénticos: ✓ verde / activa dorada / pendiente
// tenue; solo las visitadas son clickeables.

export function BootChecklistChips({
  phases,
  current,
  maxVisited,
  onSelect,
}: {
  phases: BootPhase[];
  current: number;
  maxVisited: number;
  onSelect: (step: number) => void;
}) {
  return (
    <nav
      aria-label={`Secuencia de arranque · fase ${current} de ${phases.length}`}
      className="-mx-1 overflow-x-auto px-1 pb-1"
    >
      <ol className="m-0 flex list-none items-center gap-1.5 p-0">
        {phases.map((p, i) => {
          const step = i + 1;
          const { done, active, clickable } = phaseState(step, current, maxVisited);
          return (
            <li key={p.code} className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (clickable) onSelect(step);
                }}
                disabled={!clickable && !active}
                aria-current={active ? "step" : undefined}
                aria-label={`Paso ${step} de ${phases.length} · ${p.label}`}
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 font-mono text-[9px] tracking-[0.14em] whitespace-nowrap uppercase transition-colors"
                style={{
                  borderColor: active
                    ? "color-mix(in oklab, var(--gold) 60%, transparent)"
                    : done
                      ? "color-mix(in oklab, var(--ok) 40%, transparent)"
                      : "var(--line)",
                  background: active
                    ? "color-mix(in oklab, var(--gold) 12%, transparent)"
                    : "rgba(5,5,5,0.4)",
                  color: active
                    ? "var(--gold)"
                    : done
                      ? "var(--foreground)"
                      : "var(--muted-foreground)",
                  opacity: !done && !active && !clickable ? 0.55 : 1,
                }}
              >
                {done ? (
                  <Check className="h-2.5 w-2.5" strokeWidth={3.5} style={{ color: "var(--ok)" }} />
                ) : (
                  <span className="tabular-nums">{p.code}</span>
                )}
                {p.label}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* ---------- CoreRingBackdrop — anillos del reactor como marca de agua ---------- */
//
// El motivo "calibración del núcleo": el wizard flota SOBRE el reactor.
// SVG estático con giros lentos (.j-spin-* se congelan con reduced-motion).

export function CoreRingBackdrop({ strong = false }: { strong?: boolean }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center overflow-hidden"
    >
      <svg
        viewBox="0 0 400 400"
        className={`h-[min(120vh,980px)] w-[min(120vw,980px)] ${
          strong ? "opacity-[0.13]" : "opacity-[0.06]"
        }`}
      >
        <defs>
          <linearGradient id="cal-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FFD400" />
            <stop offset="1" stopColor="#6b4e0a" />
          </linearGradient>
        </defs>
        <circle
          className="j-spin-m"
          cx="200"
          cy="200"
          r="190"
          fill="none"
          stroke="url(#cal-ring)"
          strokeWidth="1"
          strokeDasharray="2 8"
        />
        <circle
          cx="200"
          cy="200"
          r="168"
          fill="none"
          stroke="#FFD400"
          strokeWidth="1"
          opacity="0.5"
        />
        <g className="j-spin-s">
          <circle
            cx="200"
            cy="200"
            r="150"
            fill="none"
            stroke="#F5B301"
            strokeWidth="2"
            strokeDasharray="90 30 50 30 70 30"
          />
        </g>
        <g className="j-spin-f">
          <circle
            cx="200"
            cy="200"
            r="128"
            fill="none"
            stroke="#FFD400"
            strokeWidth="3"
            strokeDasharray="4 14"
          />
        </g>
        <g className="j-spin-m">
          <line x1="200" y1="20" x2="200" y2="44" stroke="#F5B301" strokeWidth="2" />
          <line x1="200" y1="356" x2="200" y2="380" stroke="#F5B301" strokeWidth="2" />
          <line x1="20" y1="200" x2="44" y2="200" stroke="#FFD400" strokeWidth="2" />
          <line x1="356" y1="200" x2="380" y2="200" stroke="#FFD400" strokeWidth="2" />
        </g>
      </svg>
    </div>
  );
}

/* ---------- ScanLog — registro de escaneo (feed `finds` revivido) ---------- */
//
// Log mono estilo terminal HUD. Recibe SOLO líneas con data real (el caller
// omite las que no tienen datos — cero números inventados acá). Las líneas
// aparecen escalonadas.

export function ScanLog({ lines }: { lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <div
      className="j-card-corner relative mb-7 overflow-hidden rounded-[10px] border p-4 backdrop-blur-[3px]"
      style={{
        background: "var(--hud-panel)",
        borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
      }}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ background: "var(--gold)" }}
      />
      <div className="mb-2.5 flex items-center gap-2">
        <span
          aria-hidden
          className="j-pulse h-1.5 w-1.5 rounded-full"
          style={{ background: "var(--ok)", boxShadow: "0 0 8px var(--ok)" }}
        />
        <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
          Registro de escaneo · último escaneo local
        </span>
      </div>
      <div className="space-y-1">
        {lines.map((line, i) => (
          <div
            key={line}
            className="animate-in fade-in slide-in-from-left-2 flex items-start gap-2 font-mono text-[11.5px] leading-relaxed duration-300"
            style={{ animationDelay: `${i * 130}ms`, animationFillMode: "both" }}
          >
            <span aria-hidden className="shrink-0 text-gold">
              ❯
            </span>
            <span className="min-w-0 text-foreground/90">{line}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- Tipografía del wizard ---------- */

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <div className="mb-3.5 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.24em] text-gold">
      <span
        aria-hidden
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ background: "var(--gold)", boxShadow: "0 0 8px var(--gold)" }}
      />
      {children}
    </div>
  );
}

export function H1({ children }: { children: ReactNode }) {
  return (
    <h1 className="font-display mb-4 text-[24px] leading-[1.14] font-bold tracking-tight text-foreground md:text-[32px]">
      {children}
    </h1>
  );
}

export function Sub({ children }: { children: ReactNode }) {
  return (
    <p
      className="mb-8 max-w-[60ch] text-[14.5px] leading-relaxed md:text-[15.5px]"
      style={{ color: "color-mix(in oklab, var(--foreground) 76%, transparent)" }}
    >
      {children}
    </p>
  );
}

export function SectionLabel({
  children,
  muted = false,
}: {
  children: ReactNode;
  muted?: boolean;
}) {
  return (
    <div
      className={`mt-1 mb-3 flex items-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.2em] ${
        muted ? "text-muted-foreground/60" : "text-muted-foreground"
      }`}
    >
      <span>{children}</span>
      <span className="h-px flex-1" style={{ background: "var(--line)" }} />
    </div>
  );
}

/* ---------- JToggle — switch HUD (verde = encendido, positivo) ---------- */

export function JToggle({
  checked,
  onChange,
  stop = false,
}: {
  checked: boolean;
  onChange: () => void;
  stop?: boolean;
}) {
  // Geometría heredada del v1: pill 28×52, knob 22 (3px de margen en ambos
  // extremos). Encendido = verde vivo con glow; apagado = neutro tenue.
  return (
    <button
      type="button"
      onClick={(e) => {
        if (stop) e.stopPropagation();
        onChange();
      }}
      role="switch"
      aria-checked={checked}
      className="relative inline-block shrink-0 cursor-pointer rounded-full transition-colors"
      style={{
        height: 28,
        width: 52,
        background: checked
          ? "linear-gradient(90deg, var(--ok), color-mix(in oklab, var(--ok) 70%, var(--gold)))"
          : "rgba(255,255,255,0.10)",
        boxShadow: checked
          ? "0 0 0 1px rgba(255,255,255,0.15) inset, 0 4px 14px -6px rgba(54,217,138,0.6)"
          : "0 0 0 1px rgba(255,255,255,0.08) inset",
      }}
    >
      <span
        aria-hidden
        className="absolute rounded-full bg-white transition-all"
        style={{
          height: 22,
          width: 22,
          top: 3,
          left: checked ? 27 : 3,
          boxShadow: "0 1px 3px rgba(0,0,0,0.35), 0 0 0 0.5px rgba(0,0,0,0.05)",
        }}
      />
    </button>
  );
}

export function ToggleRow({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onChange(!checked)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onChange(!checked);
        }
      }}
      className="flex cursor-pointer items-center justify-between rounded-[10px] border px-4 py-3 transition-colors hover:border-gold"
      style={{ background: "var(--hud-panel)", borderColor: "var(--line)" }}
    >
      <div>
        <div className="text-sm text-foreground">{label}</div>
        {hint && <div className="mt-0.5 text-[11px] text-muted-foreground">{hint}</div>}
      </div>
      <JToggle checked={checked} onChange={() => onChange(!checked)} stop />
    </div>
  );
}

/* ---------- RevealInput — input de secreto con mostrar/ocultar ---------- */

export function RevealInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [reveal, setReveal] = useState(false);
  return (
    <div className="relative">
      <input
        type={reveal ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        className="focus-orange w-full rounded-[7px] border px-3 py-2 pr-9 font-mono text-xs transition-colors"
        style={{
          background: "rgba(5,5,5,0.5)",
          borderColor: "var(--line)",
          caretColor: "var(--gold)",
        }}
      />
      <button
        type="button"
        onClick={() => setReveal((r) => !r)}
        aria-label={reveal ? "Ocultar" : "Mostrar"}
        className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
      >
        {reveal ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}

/* ---------- CredentialConnectInput — secreto + botón Conectar ---------- */

export function CredentialConnectInput({
  value,
  onChange,
  onConnect,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  onConnect: () => void;
  placeholder: string;
}) {
  const hasValue = value.trim().length > 0;
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <div className="min-w-0 flex-1">
        <RevealInput value={value} onChange={onChange} placeholder={placeholder} />
      </div>
      <button
        type="button"
        onClick={onConnect}
        disabled={!hasValue}
        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[7px] px-3.5 py-2 text-xs font-semibold transition-transform hover:scale-[1.02] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
        style={GOLD_BTN_STYLE}
      >
        Conectar <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
