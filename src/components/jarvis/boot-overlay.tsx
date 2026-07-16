/*
 * BootOverlay — pantalla de arranque JARVIS (handoff #boot): logo con
 * glow respirando, barra de progreso verde→dorado y pasos de init.
 *
 * Reglas:
 *  - UNA vez por sesión de browser (sessionStorage) — recargar dentro de
 *    la misma pestaña no repite el boot; abrir mañana sí.
 *  - prefers-reduced-motion → se salta entero (y marca visto).
 *  - Los pasos describen lo que el shell hace de verdad (cargar data
 *    local, montar capas) — sin afirmaciones de escaneos que no ocurren.
 */
import { useEffect, useState } from "react";
import imperioLogo from "@/assets/imperio-logo.webp";
import { prefersReducedMotion } from "./palette";

const BOOT_SEEN_KEY = "motor-agentico.boot-seen";

const STEPS = [
  "INICIALIZANDO NÚCLEO…",
  "CARGANDO DATOS LOCALES…",
  "MONTANDO CAPAS…",
  "NÚCLEO EN LÍNEA",
];

function markSeen() {
  try {
    window.sessionStorage.setItem(BOOT_SEEN_KEY, "1");
  } catch {
    /* sessionStorage off — el boot se repetirá, no es crítico */
  }
}

function alreadySeen(): boolean {
  try {
    return window.sessionStorage.getItem(BOOT_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function BootOverlay() {
  // null = aún no decidimos (SSR-safe); false = no mostrar; true = boot.
  const [show, setShow] = useState<boolean | null>(null);
  const [fading, setFading] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [barFull, setBarFull] = useState(false);

  useEffect(() => {
    if (alreadySeen() || prefersReducedMotion()) {
      markSeen();
      setShow(false);
      return;
    }
    setShow(true);
    markSeen();

    const raf = requestAnimationFrame(() => setBarFull(true));
    const stepInt = setInterval(() => {
      setStepIdx((i) => Math.min(i + 1, STEPS.length - 1));
    }, 420);
    const fadeT = setTimeout(() => setFading(true), 1900);
    const removeT = setTimeout(() => setShow(false), 2700);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(stepInt);
      clearTimeout(fadeT);
      clearTimeout(removeT);
    };
  }, []);

  if (!show) return null;

  return (
    <div
      aria-hidden
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-4 transition-opacity duration-700"
      style={{
        background: "radial-gradient(700px 500px at 50% 42%, #1a1408, #050505 70%)",
        opacity: fading ? 0 : 1,
        pointerEvents: fading ? "none" : "auto",
      }}
    >
      <img
        src={imperioLogo}
        alt=""
        className="j-breathe h-[120px] w-[120px] rounded-[18px]"
        style={{ filter: "drop-shadow(0 0 40px rgba(245,179,1,0.45))" }}
      />
      <div className="font-display text-[22px] font-black tracking-[6px] text-foreground">
        MOTOR <span className="text-gold">AGÉNTICO</span>
      </div>
      <div className="h-[3px] w-[280px] overflow-hidden rounded-[3px] bg-white/10">
        <i
          className="block h-full transition-[width] duration-[1600ms] ease-out"
          style={{
            width: barFull ? "100%" : "0%",
            background: "linear-gradient(90deg, var(--ok), var(--gold))",
          }}
        />
      </div>
      <div className="font-mono text-[11px] tracking-[2px] text-muted-foreground">
        {STEPS[stepIdx]}
      </div>
    </div>
  );
}
