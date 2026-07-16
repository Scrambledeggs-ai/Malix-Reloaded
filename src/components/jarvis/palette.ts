/*
 * Paleta JARVIS — fuente de verdad en hex para dibujar en <canvas> y SVG,
 * donde var() no aplica. Espejo exacto de los tokens oklch de styles.css
 * (handoff design-handoff-jarvis/, §5). Si cambias un color acá, cámbialo
 * también en styles.css.
 */
export const J = {
  bg: "#050505",
  bg2: "#0a0a0a",
  panel: "#161104",
  gold: "#F5B301",
  goldHi: "#FFD400",
  goldDeep: "#6b4e0a",
  cream: "#F0ECE0",
  muted: "#8a8576",
  green: "#36d98a",
  pink: "#ED93B1",
  orange: "#EF9F27",
  blue: "#5aa6ef",
  violet: "#9a7bd6",
  /* línea HUD: dorado al 16% */
  line: "rgba(245,179,1,0.16)",
} as const;

/* Tono de acento por categoría de prescripción del Sueño y tipo de nodo.
   Mismo mapa que usaba DREAM_PALETTES en v1 (pink/orange/blue/yellow). */
export const CATEGORY_TONES: Record<string, string> = {
  MEMORY: J.pink,
  COST: J.orange,
  SKILLS: J.blue,
  WORKFLOW: J.goldHi,
};

/* ¿El usuario pidió menos movimiento? Los canvas leen esto para congelar
   rotaciones decorativas (las animaciones CSS se apagan vía media query). */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
