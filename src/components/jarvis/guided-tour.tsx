/*
 * GuidedTour — recorrido guiado post-onboarding (parte 2 del onboarding).
 *
 * Después de Activar el wizard, el Motor recorre capa por capa: navega a
 * cada ruta, oscurece la pantalla con un tinte y abre un "spotlight" sobre
 * el botón del riel correspondiente (box-shadow gigante = agujero de luz),
 * con una card HUD que explica qué hay ahí. Siguiente/Anterior/Saltar.
 *
 * Arquitectura: vive en el shell (__root) porque navega ENTRE rutas — si
 * viviera en una ruta, el propio tour se desmontaría al avanzar. Se dispara
 * por el evento window "motor-agentico:start-tour" (lo emite Home al
 * consumir el sentinel just-installed, y la ⌘K como "Recorrido") y se gatea
 * con motor-agentico.tour-seen.v1 para el auto-arranque (el manual siempre
 * puede re-verlo).
 *
 * Honestidad: el tour describe FUNCIONES, no números — cero datos fabricados.
 */
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";

export const TOUR_SEEN_KEY = "motor-agentico.tour-seen.v1";
export const TOUR_EVENT = "motor-agentico:start-tour";

type TourStep = {
  to: string;
  /** href del botón del riel a iluminar (spotlight) */
  target: string;
  eyebrow: string;
  title: string;
  body: string;
};

const STEPS: TourStep[] = [
  {
    to: "/",
    target: "/",
    eyebrow: "◎ Vista",
    title: "Tu núcleo",
    body: "El Operator Score resume la salud de tu stack: memoria, ROI y actividad reales. Los orbitales muestran tu gasto, tu ahorro y tus turnos de la semana. Haz clic en el score para ver cómo se calcula.",
  },
  {
    to: "/costo",
    target: "/costo",
    eyebrow: "$ Costo",
    title: "Cuánto pagas, cuánto sacas",
    body: "KPIs por período, las ventanas de tu plan en vivo, el equivalente API por modelo y el desglose completo. Si tu plan cambia de precio, edítalo con el lápiz y todo se recalcula.",
  },
  {
    to: "/memory",
    target: "/memory",
    eyebrow: "✦ Memoria",
    title: "Tu cerebro de IA, visible",
    body: "Cada nodo es un archivo real de tu memoria. Arrastra para orbitar (también desde arriba), prende Nombres o Conexiones, filtra por fuente y haz clic en un nodo para inspeccionarlo.",
  },
  {
    to: "/dream",
    target: "/dream",
    eyebrow: "☾ Sueño",
    title: "Trabaja mientras duermes",
    body: "Cada noche el Sueño analiza tus últimas 24 horas y deja prescripciones accionables, cada una con su comando listo para copiar. Aplica las que te sirvan y salta el resto.",
  },
  {
    to: "/agents",
    target: "/agents",
    eyebrow: "⌬ Agentes",
    title: "Tu imperio agéntico",
    body: "Quién está despierto ahora, en qué canales te escuchan (Telegram, email…) y qué va a correr solo — el cron consolidado de todo tu stack en una sola línea de tiempo.",
  },
  {
    to: "/skills",
    target: "/skills",
    eyebrow: "⚡ Skills",
    title: "Tu arsenal",
    body: "Todas tus skills de Claude Code con su uso real. Calibra cuántos minutos te ahorra cada una y el Motor convierte tu actividad en horas y dinero — sin inventar nada.",
  },
  {
    to: "/activity",
    target: "/activity",
    eyebrow: "∿ Actividad",
    title: "Cada sesión, registrada",
    body: "El feed de tus ejecuciones: modelo exacto, duración, herramientas, tokens y costo. Ordena por cualquier columna con un clic.",
  },
  {
    to: "/workspaces",
    target: "/workspaces",
    eyebrow: "▤ Proyectos",
    title: "Tus workspaces",
    body: "Cada proyecto con sus sesiones recientes, las skills que usaste ahí y su memoria. Entra a cualquiera para el detalle completo.",
  },
  {
    to: "/",
    target: "/settings",
    eyebrow: "✓ Listo",
    title: "Tu imperio, en línea",
    body: "Eso es todo. En Ajustes puedes volver a correr la calibración cuando quieras, y con ⌘K saltas a cualquier parte al instante. El Motor trabaja 100% local: nada sale de tu máquina.",
  },
];

function markSeen() {
  try {
    localStorage.setItem(TOUR_SEEN_KEY, "1");
  } catch {
    /* localStorage off — el tour simplemente no se re-gatea */
  }
}

export function GuidedTour() {
  const navigate = useNavigate();
  const [step, setStep] = useState<number | null>(null); // null = cerrado
  const [rect, setRect] = useState<DOMRect | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  // Apertura por evento global (Home post-onboarding / ⌘K "Recorrido").
  useEffect(() => {
    const onStart = () => setStep(0);
    window.addEventListener(TOUR_EVENT, onStart);
    return () => window.removeEventListener(TOUR_EVENT, onStart);
  }, []);

  const close = useCallback(() => {
    markSeen();
    setStep(null);
  }, []);

  // Al cambiar de paso: navegar a la ruta y medir el botón del riel a
  // iluminar. El riel es fixed, así que la medición es estable; se re-mide
  // en resize por si cambia el layout.
  useEffect(() => {
    if (step === null) return;
    const s = STEPS[step];
    navigate({ to: s.to });
    const measure = () => {
      const el = document.querySelector(
        `nav[aria-label="Capas del Motor"] a[href="${s.target}"]`,
      ) as HTMLElement | null;
      setRect(el ? el.getBoundingClientRect() : null);
    };
    // pequeño defer: deja que la navegación pinte antes de medir
    const t = setTimeout(measure, 80);
    window.addEventListener("resize", measure);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", measure);
    };
  }, [step, navigate]);

  // Teclado: → / Enter avanza, ← retrocede, Escape salta.
  useEffect(() => {
    if (step === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        setStep((v) => (v !== null && v < STEPS.length - 1 ? v + 1 : (close(), null)));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setStep((v) => (v !== null && v > 0 ? v - 1 : v));
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [step, close]);

  if (step === null) return null;
  const s = STEPS[step];
  const last = step === STEPS.length - 1;

  // Posición de la card: a la derecha del botón iluminado (desktop). Sin
  // target (móvil: el riel está oculto) → card centrada, sin spotlight.
  const cardStyle: React.CSSProperties = rect
    ? {
        position: "fixed",
        left: Math.min(rect.right + 26, Math.max(8, window.innerWidth - 420)),
        top: Math.min(Math.max(12, rect.top - 40), window.innerHeight - 300),
      }
    : {
        position: "fixed",
        left: "50%",
        bottom: 24,
        transform: "translateX(-50%)",
      };

  return (
    <div className="fixed inset-0 z-[75]" role="dialog" aria-label="Recorrido guiado">
      {/* Tinte + spotlight: el agujero de luz es un div transparente sobre el
          target con un box-shadow gigante que oscurece TODO lo demás. */}
      {rect ? (
        <div
          aria-hidden
          className="pointer-events-none fixed rounded-[12px] border-2 transition-all duration-300"
          style={{
            left: rect.left - 5,
            top: rect.top - 5,
            width: rect.width + 10,
            height: rect.height + 10,
            borderColor: "var(--gold)",
            boxShadow: "0 0 0 9999px rgba(0,0,0,0.72), 0 0 24px rgba(245,179,1,0.55)",
          }}
        />
      ) : (
        <div aria-hidden className="fixed inset-0 bg-black/72" />
      )}

      {/* Flecha hacia el target (solo desktop con spotlight) */}
      {rect && (
        <div
          aria-hidden
          className="pointer-events-none fixed transition-all duration-300"
          style={{
            left: rect.right + 8,
            top: rect.top + rect.height / 2 - 7,
            width: 0,
            height: 0,
            borderTop: "7px solid transparent",
            borderBottom: "7px solid transparent",
            borderRight: "12px solid var(--gold)",
          }}
        />
      )}

      {/* Card del paso — estilo HUD */}
      <div
        ref={cardRef}
        className="j-card-corner w-[min(92vw,390px)] rounded-[12px] border p-5 backdrop-blur-md transition-all duration-300"
        style={{
          ...cardStyle,
          background: "rgba(10,8,2,0.94)",
          borderColor: "color-mix(in oklab, var(--gold) 40%, transparent)",
          boxShadow: "0 18px 60px rgba(0,0,0,0.6)",
        }}
      >
        <div className="mb-1 flex items-center justify-between">
          <span className="font-mono text-[10px] tracking-[0.22em] text-gold uppercase">
            Recorrido · {step + 1}/{STEPS.length}
          </span>
          <span className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
            {s.eyebrow}
          </span>
        </div>
        {/* Pista de progreso */}
        <div className="mb-3 flex gap-1" aria-hidden>
          {STEPS.map((_, i) => (
            <span
              key={i}
              className="h-[3px] flex-1 rounded-full transition-colors"
              style={{
                background:
                  i <= step ? "var(--gold)" : "color-mix(in oklab, var(--gold) 15%, transparent)",
              }}
            />
          ))}
        </div>
        <div className="font-display text-lg font-bold text-foreground">{s.title}</div>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">{s.body}</p>
        <div className="mt-4 flex items-center gap-2">
          <button
            onClick={close}
            className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase transition-colors hover:text-foreground"
          >
            Saltar recorrido
          </button>
          <span className="flex-1" />
          {step > 0 && (
            <button
              onClick={() => setStep(step - 1)}
              className="rounded-md border px-3 py-1.5 font-mono text-[11px] tracking-wider uppercase transition-colors hover:border-gold"
              style={{ borderColor: "var(--line)" }}
            >
              Anterior
            </button>
          )}
          <button
            onClick={() => (last ? close() : setStep(step + 1))}
            className="rounded-md bg-gold px-4 py-1.5 font-mono text-[11px] font-semibold tracking-wider text-black uppercase transition-transform hover:scale-[1.03]"
          >
            {last ? "Terminar ✓" : "Siguiente →"}
          </button>
        </div>
      </div>
    </div>
  );
}
