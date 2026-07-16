import { useEffect, useState } from "react";

/*
 * Racha de días consecutivos abriendo Motor — extraída de app-sidebar.tsx
 * en el rediseño v2 JARVIS para que el shell nuevo, la status bar y el
 * home la compartan sin depender del sidebar viejo.
 *
 * KEYS INTOCABLES (CLAUDE.md regla 2): renombrarlas = borrarle la racha
 * al miembro en el upgrade.
 */
export const STREAK_COUNT_KEY = "motor-agentico.streak.count.v1";
export const STREAK_DATE_KEY = "motor-agentico.streak.last-date.v1";

/**
 * useStreak — días consecutivos abriendo Motor. La escritura a
 * localStorage corre en el effect de cada consumer que monta; es
 * idempotente el mismo día, así que múltiples consumers no duplican.
 * IMPORTANTE: al menos UN consumer debe quedar montado en toda ruta
 * (el TopBar del shell v2 cumple ese rol) o la racha deja de contar.
 *
 * Patrón Duolingo: feedback diario sutil que crea hábito.
 */
export function useStreak() {
  const [count, setCount] = useState<number>(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const today = new Date();
      const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(yesterday.getDate()).padStart(2, "0")}`;

      const lastDate = window.localStorage.getItem(STREAK_DATE_KEY);
      const stored = Number(window.localStorage.getItem(STREAK_COUNT_KEY) ?? 0);

      let next: number;
      if (lastDate === todayKey) {
        next = stored || 1;
      } else if (lastDate === yesterdayKey) {
        next = stored + 1;
        window.localStorage.setItem(STREAK_DATE_KEY, todayKey);
        window.localStorage.setItem(STREAK_COUNT_KEY, String(next));
      } else {
        next = 1;
        window.localStorage.setItem(STREAK_DATE_KEY, todayKey);
        window.localStorage.setItem(STREAK_COUNT_KEY, String(next));
      }
      setCount(next);
    } catch {
      // localStorage off — no streak shown
    }
  }, []);

  return count;
}
