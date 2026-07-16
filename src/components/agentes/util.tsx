/*
 * Helpers compartidos de la capa Agentes (/agents).
 *
 * translateAgo: el aggregator y los endpoints emiten timestamps en EN
 * ("13h ago", "never") por back-compat — se traducen SIEMPRE en display,
 * nunca en el JSON (contrato de scripts/aggregate.ts humanAgo).
 */
import type { ReactNode } from "react";

export function translateAgo(s: string | undefined | null): string {
  if (!s || s === "—") return "—";
  if (/^never$/i.test(s)) return "nunca";
  return s
    .replace(/^just now$/i, "ahora mismo")
    .replace(/ ago$/, "")
    .replace(/^(?!hace |ahora )/, "hace ");
}

/* "hace X" calculado en vivo desde un epoch — preferirlo sobre los strings
   lastActiveAgo del aggregator, que quedan congelados al momento del escaneo
   y envejecen mal (frescura falsa). */
export function agoFromMs(ms: number): string {
  const mins = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (mins < 1) return "ahora mismo";
  if (mins < 60) return `hace ${mins}m`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `hace ${hours}h`;
  return `hace ${Math.round(hours / 24)}d`;
}

/* Encabezado de sección estilo JARVIS: eyebrow mono "//", título Orbitron,
   descripción opcional y slot derecho (nota de refresco, links). */
export function SectionHead({
  eyebrow,
  title,
  description,
  right,
}: {
  eyebrow: string;
  title: string;
  description?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
      <div>
        <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-gold-lo">
          {"// "}
          {eyebrow}
        </div>
        <h2 className="mt-0.5 font-display text-[15px] font-bold uppercase tracking-[0.12em] text-foreground">
          <span className="mr-1.5 font-mono text-gold">/</span>
          {title}
        </h2>
        {description ? (
          <p className="mt-1.5 max-w-2xl text-[12px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {right}
    </div>
  );
}

/* Empty state honesto: borde punteado + instrucción exacta para salir de él.
   El contenido lo decide el caller (comando concreto, no placeholder). */
export function EmptyCard({ children }: { children: ReactNode }) {
  return (
    <div
      className="rounded-[10px] border border-dashed p-6 text-center text-[12px] leading-relaxed text-muted-foreground"
      style={{ borderColor: "color-mix(in oklab, var(--gold) 28%, transparent)" }}
    >
      {children}
    </div>
  );
}
