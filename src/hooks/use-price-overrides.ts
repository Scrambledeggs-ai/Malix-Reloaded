import { useCallback, useSyncExternalStore } from "react";

const LS_KEY = "motor-agentico-price-overrides";

export interface PriceOverrides {
  [slug: string]: number; // slug → monthly price
}

/*
 * Store a nivel módulo compartido por TODAS las instancias del hook.
 * v2 fix (bug C4/C5 completo): con useState por instancia, setPrice solo
 * re-renderizaba al componente que editó (SubscriptionStrip) y el KPI héroe
 * de la misma página quedaba con el precio viejo hasta el reload. Ahora
 * setPrice actualiza un snapshot único y notifica a todos los consumers
 * (costo, share, index) vía useSyncExternalStore.
 */
const EMPTY: PriceOverrides = {};
let snapshot: PriceOverrides = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function loadOverrides(): PriceOverrides {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveOverrides(o: PriceOverrides) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(o));
  } catch {
    // localStorage off — el override vive solo en memoria esta sesión
  }
}

function emit() {
  for (const l of listeners) l();
}

/* La lectura de localStorage ocurre recién acá (nunca en render): garantiza
   que el primer render cliente sea idéntico al del server ({}). La key de
   localStorage NO cambia — solo CUÁNDO se lee. */
function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  const fromDisk = loadOverrides();
  if (Object.keys(fromDisk).length > 0) snapshot = fromDisk;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Primer subscribe (fase de effects, post-hydration): carga los overrides
  // guardados y notifica — React re-chequea el snapshot tras suscribirse.
  if (!loaded) {
    ensureLoaded();
    if (snapshot !== EMPTY) emit();
  }
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): PriceOverrides {
  return snapshot;
}

function getServerSnapshot(): PriceOverrides {
  return EMPTY;
}

function setPriceInStore(slug: string, price: number) {
  ensureLoaded();
  snapshot = { ...snapshot, [slug]: price };
  saveOverrides(snapshot);
  emit();
}

/**
 * Hook to manage user-editable subscription prices.
 * Prices detected by the aggregator can be overridden by the user
 * and stored in localStorage. The override persists across page reloads
 * but doesn't pollute the git repo.
 */
export function usePriceOverrides() {
  const overrides = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setPrice = useCallback((slug: string, price: number) => {
    setPriceInStore(slug, price);
  }, []);

  /** Get the effective price: user override > aggregator default > null */
  const getPrice = useCallback(
    (slug: string, detectedPrice: number | null): number | null => {
      if (slug in overrides) return overrides[slug];
      return detectedPrice;
    },
    [overrides],
  );

  return { overrides, setPrice, getPrice };
}
