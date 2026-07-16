/**
 * Guardián Imperial — contrato de datos.
 *
 * El Guardián es un módulo de seguridad/privacidad local: reaprovecha el mismo
 * acceso de solo-lectura que ya usa el aggregator (credenciales, MCP, memorias,
 * proyectos) para revisar tu "muralla" y darte un Security Score 0–100.
 *
 * Este archivo es la ÚNICA fuente de verdad de la forma de los datos. Tanto el
 * scanner (scripts/guardian-scan.ts, que escribe) como la página (/guardian, que
 * lee) usan estos tipos + el schema zod, para que nunca se desincronicen — justo
 * el "schema zod compartido writer↔reader" que pedía el análisis.
 */
import { z } from "zod";

/** Estado de un chequeo, de mejor a peor. `skipped` = no se pudo revisar. */
export const GuardianStatus = z.enum(["ok", "warn", "danger", "skipped"]);
export type GuardianStatus = z.infer<typeof GuardianStatus>;

/** Un hallazgo concreto dentro de un chequeo (ej: un archivo con una llave). */
export const GuardianItemSchema = z.object({
  /** Ruta YA anonimizada (home → ~) o etiqueta legible. Nunca PII cruda. */
  label: z.string(),
  /** Detalle corto y humano: "API key de OpenAI en texto plano". */
  detail: z.string().optional(),
  /** Severidad de este ítem puntual (hereda la del check si se omite). */
  status: GuardianStatus.optional(),
});
export type GuardianItem = z.infer<typeof GuardianItemSchema>;

/** Un chequeo del Guardián, escrito en lenguaje de a pie. */
export const GuardianCheckSchema = z.object({
  id: z.string(),
  /** Título amigable, no jerga: "Llaves a la vista". */
  title: z.string(),
  /** Categoría para agrupar/iconos. */
  category: z.enum(["secretos", "git", "credenciales", "acceso", "egreso", "privacidad", "origen"]),
  status: GuardianStatus,
  /** Explicación coloquial de QUÉ revisó y qué encontró. */
  plain: z.string(),
  /** Por qué te importa, en una línea, sin asustar. */
  why: z.string(),
  /** Qué hacer al respecto, accionable y simple. */
  fix: z.string(),
  /** Cuántas cosas encontró (0 = limpio). */
  found: z.number().int().nonnegative().default(0),
  /** Detalles (máx ~12, el scanner trunca). */
  items: z.array(GuardianItemSchema).default([]),
});
export type GuardianCheck = z.infer<typeof GuardianCheckSchema>;

/** El reporte completo que vive bajo `liveData.guardian`. */
export const GuardianReportSchema = z.object({
  generatedAt: z.string(),
  /** 0–100. Más alto = mejor defendido. */
  score: z.number().min(0).max(100),
  /** true si es el reporte de ejemplo (muestra el badge DATOS DEMO). */
  isExample: z.boolean().optional(),
  summary: z.object({
    danger: z.number().int().nonnegative(),
    warn: z.number().int().nonnegative(),
    ok: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  }),
  /** Histórico de score (uno por día, máx 30) para dibujar la tendencia. */
  history: z
    .array(z.object({ date: z.string(), score: z.number().min(0).max(100) }))
    .default([]),
  checks: z.array(GuardianCheckSchema),
});
export type GuardianReport = z.infer<typeof GuardianReportSchema>;

// ---------------------------------------------------------------------------
// Helpers compartidos (mismos bandos de color en scanner y UI)
// ---------------------------------------------------------------------------

export type GuardianTone = "good" | "gold" | "warn" | "danger";

/** Rango del score → grado con sabor Imperio + tono de color. */
export function gradeFor(score: number): { grade: string; tone: GuardianTone; line: string } {
  if (score >= 85)
    return {
      grade: "Fortaleza",
      tone: "good",
      line: "Tu imperio está bien defendido. Sigue así.",
    };
  if (score >= 60)
    return {
      grade: "Vigilante",
      tone: "gold",
      line: "Vas por buen camino, con un par de puertas por cerrar.",
    };
  if (score >= 35)
    return {
      grade: "Expuesto",
      tone: "warn",
      line: "Hay brechas que conviene cerrar pronto.",
    };
  return {
    grade: "En riesgo",
    tone: "danger",
    line: "Tu muralla tiene huecos importantes. Vale la pena atenderlos hoy.",
  };
}

/**
 * Calcula el score a partir de los checks. Determinista: scanner y UI coinciden.
 *
 * La penalización es sensible al VOLUMEN: no es lo mismo un proyecto con una
 * llave suelta que otro sangrando 4 secretos y una llave privada en Git. Cada
 * hallazgo extra dentro de un mismo check pesa más, con tope por check para que
 * un solo problema no hunda todo el score de golpe.
 */
export function scoreFromChecks(checks: GuardianCheck[]): number {
  let score = 100;
  for (const c of checks) {
    if (c.status === "danger") {
      const extra = Math.min(Math.max(c.found - 1, 0), 3); // hasta 3 hallazgos extra cuentan
      score -= 25 + 6 * extra; // 25–43 por check crítico
    } else if (c.status === "warn") {
      const extra = Math.min(Math.max(c.found - 1, 0), 3);
      score -= 8 + 2 * extra; // 8–14 por advertencia
    }
  }
  return Math.max(0, Math.min(100, Math.round(score)));
}

/** Resumen de conteos por estado (ignora `skipped`). */
export function summarize(checks: GuardianCheck[]): GuardianReport["summary"] {
  const danger = checks.filter((c) => c.status === "danger").length;
  const warn = checks.filter((c) => c.status === "warn").length;
  const ok = checks.filter((c) => c.status === "ok").length;
  return { danger, warn, ok, total: checks.length };
}
