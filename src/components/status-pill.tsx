import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

// Tono JARVIS por estado: verde (--ok) SOLO para estados positivos, dorado
// para los que piden atención, destructive para roto/faltante, tonos HUD
// para scope. Las claves técnicas quedan en inglés porque son contrato con
// la data (aggregator/mock-data); solo el render visible se traduce.
const TONES: Record<string, string> = {
  healthy: "var(--ok)",
  active: "var(--ok)",
  success: "var(--ok)",
  stale: "var(--gold)",
  "needs review": "var(--gold)",
  interrupted: "var(--gold)",
  unused: "var(--muted-foreground)",
  missing: "var(--destructive)",
  failed: "var(--destructive)",
  broken: "var(--destructive)",
  global: "var(--hud-blue)",
  workspace: "var(--hud-violet)",
};

// Etiquetas en español para los estados que se muestran en la UI.
const STATUS_ES: Record<string, string> = {
  healthy: "saludable",
  active: "activa",
  success: "ok",
  stale: "olvidada",
  "needs review": "requiere revisión",
  interrupted: "interrumpida",
  unused: "sin uso",
  missing: "faltante",
  failed: "fallida",
  broken: "rota",
  global: "global",
  workspace: "workspace",
};

export function StatusPill({
  status,
  className,
}: {
  status: string | null | undefined;
  className?: string;
}) {
  // Tolerante a data corrupta del aggregator: un run sin status renderiza
  // "—" neutro en vez de tumbar la ruta entera con undefined.toLowerCase().
  const key = String(status ?? "").toLowerCase();
  const label = key ? (STATUS_ES[key] ?? String(status)) : "—";
  const tone = TONES[key] ?? "var(--muted-foreground)";
  // color-mix sobre la var del tono: mismo color en texto/fondo/borde sin
  // duplicar la paleta en clases raw.
  const style: CSSProperties = {
    color: tone,
    background: `color-mix(in oklab, ${tone} 12%, transparent)`,
    borderColor: `color-mix(in oklab, ${tone} 35%, transparent)`,
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em] whitespace-nowrap",
        className,
      )}
      style={style}
    >
      {label}
    </span>
  );
}
