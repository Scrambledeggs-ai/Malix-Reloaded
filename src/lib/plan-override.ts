import { useCallback, useSyncExternalStore } from "react";

/*
 * Override manual del plan de Claude.
 *
 * El aggregator ADIVINA el plan por volumen de mensajes (heurística en
 * scripts/aggregate.ts → detectClaudeAuth) y a los usuarios intensivos de
 * Max 5x los clasifica como Max 20x — queja real de la comunidad: el
 * dashboard les mostraba un plan de $200 teniendo el de $100. Este store
 * deja al operador fijar su plan real desde Ajustes; "" = auto (detectado).
 *
 * Misma arquitectura que use-price-overrides: store a nivel módulo +
 * useSyncExternalStore para que topbar, /costo y las ventanas de uso
 * converjan en vivo, y carga de localStorage recién en el primer subscribe
 * (post-hydration) para que el primer render cliente = server.
 */

const LS_KEY = "motor-agentico.plan-override.v1";

export type ClaudePlan = "Claude Pro" | "Claude Max 5x" | "Claude Max 20x";

/* Espejo de las constantes del aggregator (PLAN_5H_MESSAGE_CAPS,
   PLAN_WEEKLY_CAPS, sonnetCap y precio de lista). Si cambian allá,
   actualizar acá. */
export const PLAN_TIERS: Record<
  ClaudePlan,
  { cap5h: number; capWeekly: number; capSonnet: number; listPrice: number }
> = {
  "Claude Pro": { cap5h: 45, capWeekly: 300, capSonnet: 200, listPrice: 20 },
  "Claude Max 5x": { cap5h: 225, capWeekly: 1500, capSonnet: 5000, listPrice: 100 },
  "Claude Max 20x": { cap5h: 900, capWeekly: 5000, capSonnet: 5000, listPrice: 200 },
};

export const PLAN_OPTIONS = Object.keys(PLAN_TIERS) as ClaudePlan[];

const EMPTY = ""; // auto — usar el plan detectado por el aggregator
let snapshot: string = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function load(): string {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw && raw in PLAN_TIERS ? raw : EMPTY;
  } catch {
    return EMPTY;
  }
}

function save(v: string) {
  try {
    if (v) localStorage.setItem(LS_KEY, v);
    else localStorage.removeItem(LS_KEY);
  } catch {
    /* localStorage off — el override vive solo en memoria esta sesión */
  }
}

function emit() {
  for (const l of listeners) l();
}

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  snapshot = load();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!loaded) {
    ensureLoaded();
    if (snapshot !== EMPTY) emit();
  }
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => snapshot;
const getServerSnapshot = () => EMPTY;

function setPlanInStore(plan: string) {
  ensureLoaded();
  snapshot = plan in PLAN_TIERS ? plan : EMPTY;
  save(snapshot);
  emit();
}

/** Ventana de uso de Claude con los caps del plan elegido (usados = data real). */
export function applyPlanToWindow(cw: any, plan: ClaudePlan): any {
  const t = PLAN_TIERS[plan];
  const pct = (used: number, cap: number) =>
    cap > 0 ? Math.min(100, Math.round((used / cap) * 100)) : 0;
  const remapWindow = (w: any) => {
    const label = String(w?.label ?? "");
    const cap = /sonnet/i.test(label)
      ? t.capSonnet
      : /semanal|weekly|7d/i.test(label)
        ? t.capWeekly
        : t.cap5h;
    return { ...w, cap, pct: pct(Number(w?.used) || 0, cap) };
  };
  return {
    ...cw,
    plan,
    messageCap: t.cap5h,
    pctUsed: pct(Number(cw?.messagesUsed) || 0, t.cap5h),
    windows: Array.isArray(cw?.windows) ? cw.windows.map(remapWindow) : cw?.windows,
  };
}

/**
 * Precio mensual "detectado" de Claude respetando el plan elegido: con
 * override manda el precio de lista de ese plan; sin override, el que
 * estimó el aggregator. El override de PRECIO del lápiz (usePriceOverrides)
 * se aplica DESPUÉS en cada call site — cascada: lápiz > plan > detectado.
 */
export function claudeDetectedMonthly(claudeSub: any, override: ClaudePlan | ""): number | null {
  if (override) return PLAN_TIERS[override].listPrice;
  return Number.isFinite(claudeSub?.monthlyPrice) ? claudeSub.monthlyPrice : null;
}

/**
 * Plan efectivo de Claude: override del operador > detectado por el
 * aggregator. `overridden` permite a la UI marcar que es manual.
 */
export function usePlanOverride() {
  const override = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setPlan = useCallback((plan: string) => {
    setPlanInStore(plan);
  }, []);

  const effectivePlan = useCallback(
    (detected: string | undefined | null): string | undefined =>
      (override as ClaudePlan) || detected || undefined,
    [override],
  );

  return { override: override as ClaudePlan | "", setPlan, effectivePlan };
}
