/*
 * Tipos y helpers puros de la capa Sueño (/dream) — portados de la lógica
 * v1 del home (docs-dev/v2-jarvis/reference/index-v1.tsx.txt). Acá viven los
 * gates de honestidad temporales: nunca presentar un dream viejo como fresco
 * y nunca mostrar una hora que no venga de un generatedAt parseable.
 */

export type DreamTone = "pink" | "orange" | "blue" | "yellow";
export type DreamCat = "MEMORY" | "COST" | "SKILLS" | "WORKFLOW";

/* Shape de ld.dream.prescriptions[] — el aggregator inlina el JSON de
   ~/.motor-agentico/dreams/dream-{fecha}.json tal cual (impactos pueden
   venir null: se muestran solo si Number.isFinite). */
export interface DreamSuggestion {
  id?: string;
  cat: DreamCat;
  tone: DreamTone;
  headline: string;
  prescription: string;
  evidence: string[];
  command?: string;
  dollarImpact: number | null;
  timeImpactMins: number | null;
}

/* Prescripción visible en el carrusel — conserva su índice original para
   que el dismiss apunte al item correcto aunque la lista filtrada cambie. */
export type DreamVisible = DreamSuggestion & { originalIndex: number };

/* Cuenta SOLO prescripciones renderizables (headline + prescription reales).
   Todo contador visible (ticker, Atención Ahora, hero, panel) debe usar esto
   — contar entradas basura de un dream corrupto = número inventado. */
export function validPrescriptionCount(prescriptions: unknown): number {
  if (!Array.isArray(prescriptions)) return 0;
  return prescriptions.filter(
    (p: any) =>
      p &&
      typeof p.headline === "string" &&
      p.headline.trim().length > 0 &&
      typeof p.prescription === "string",
  ).length;
}

/* Días calendario desde que se generó el dream (0 = hoy, 1 = ayer; negativo
   = fecha FUTURA, p.ej. reloj desincronizado o JSON editado a mano — jamás
   tratarla como fresca). null si no hay generatedAt parseable — sin fecha
   real no se afirma frescura. */
export function dreamAgeDays(generatedAt: string | null | undefined): number | null {
  if (!generatedAt) return null;
  const gen = new Date(generatedAt);
  if (Number.isNaN(gen.getTime())) return null;
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((startOf(new Date()) - startOf(gen)) / 86_400_000);
}

/* Label de generación para el eyebrow/panel: hora sola solo si el dream es
   de HOY; de ayer → "ayer · hora"; más viejo O FUTURO (edad negativa) →
   fecha + hora — la edad real siempre a la vista, jamás una fecha futura
   presentada como "hoy". null sin generatedAt parseable ("nunca una hora
   inventada"). */
export function generatedLabel(generatedAt: string | null | undefined): string | null {
  if (!generatedAt) return null;
  const gen = new Date(generatedAt);
  if (Number.isNaN(gen.getTime())) return null;
  const hora = gen.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
  const age = dreamAgeDays(generatedAt);
  if (age !== null && (age > 1 || age < 0)) {
    return `${gen.toLocaleDateString("es", { day: "numeric", month: "short" })} · ${hora}`;
  }
  if (age === 1) return `ayer · ${hora}`;
  return hora;
}

/* Sub-headline por categoría (mismo mapa headlineByCat de v1). */
export const CAT_LABELS: Record<string, string> = {
  MEMORY: "Afila tu memoria",
  COST: "Gasta con más cabeza",
  SKILLS: "Compón tus skills",
  WORKFLOW: "Cierra el ciclo",
};

/* Accent de HudCard por categoría — espeja CATEGORY_TONES de palette.ts. */
export const CAT_ACCENTS: Record<string, "pink" | "orange" | "blue" | "yellow"> = {
  MEMORY: "pink",
  COST: "orange",
  SKILLS: "blue",
  WORKFLOW: "yellow",
};

/* "$X/mes · Y min" — SOLO campos Number.isFinite (los impactos del dream
   pueden venir null y jamás se rellenan). null si no hay ninguno. */
export function impactLabel(d: DreamSuggestion): string | null {
  const parts: string[] = [];
  if (Number.isFinite(d.dollarImpact)) parts.push(`$${d.dollarImpact}/mes`);
  if (Number.isFinite(d.timeImpactMins)) parts.push(`${d.timeImpactMins} min`);
  return parts.length > 0 ? parts.join(" · ") : null;
}
