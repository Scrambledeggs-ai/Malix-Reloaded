/*
 * Vista (/) — capa insignia del rediseño v2 JARVIS.
 *
 * Centro: arc reactor con el OPERATOR SCORE real (count-up post-mount),
 * globo de partículas decorativo detrás y 4 métricas orbitales reales.
 * Panel derecho: resumen del sistema (metrics gateadas), NowWorkingOn,
 * AtencionAhora y tiles de navegación a las demás capas.
 *
 * Contratos que este archivo preserva del Home v1 (mapa-index-home.md):
 *  - Secciones 1-5 y 27: WelcomeCeremony, SavingsCelebration, SetupModal +
 *    nudge data-aware y los 3 efectos de onboarding — MISMO comportamiento,
 *    solo restyle. Las keys de localStorage son intocables.
 *  - Sección 6: la racha vive como core-tag del reactor (sin rangos/niveles
 *    por diseño; el saludo se movió al topbar del shell).
 *  - Sección 7: computeOperatorScore con la fórmula EXACTA "sin regalos".
 *  - Sección 8: NowWorkingOn con el gate de pulso <60min.
 *  - Sección 14: AtencionAhora (el tile del Sueño ahora linkea a /dream).
 *  - Los badges DATOS DEMO / FALTA SESIÓN viven en el topbar del shell —
 *    acá solo se mantienen los gates internos (hasRealActivity) que el
 *    onboarding necesita.
 *
 * Regla de datos: TODO entra por useLiveData() (React Query dedupea) o por
 * props — cero globals `let` re-hidratados en render (trampa v1 eliminada).
 * SSR: el primer render del cliente es idéntico al del server; localStorage,
 * Date y canvas entran recién post-mount (useEffect) o post-fetch.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { SetupModal } from "./setup";
import { useLiveData } from "@/lib/use-live-data";
import { validPrescriptionCount } from "@/components/dream/dream-data";
import { TOUR_EVENT, TOUR_SEEN_KEY } from "@/components/jarvis/guided-tour";
import { useStreak } from "@/lib/streak";
import { useTimeSaved, runsIn, formatHours } from "@/lib/time-saved";
import { usePriceOverrides } from "@/hooks/use-price-overrides";
import { claudeDetectedMonthly, usePlanOverride } from "@/lib/plan-override";
import { agoFromMs } from "@/components/agentes/util";
import imperioLogo from "@/assets/imperio-logo.webp";
import { StageLayout } from "@/components/jarvis/stage";
import { DHead, DSub, HudBar, HudCmd, HudTag, Metric } from "@/components/jarvis/hud";
import { prefersReducedMotion } from "@/components/jarvis/palette";
import {
  Activity as ActivityIcon,
  ArrowUpRight,
  Clock,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  motion,
  useMotionValue,
  useTransform,
  animate,
  useReducedMotion,
  AnimatePresence,
} from "framer-motion";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Inicio — Motor Agéntico" },
      {
        name: "description",
        content:
          "Centro del operador: score real, gasto en IA, tiempo ahorrado y las señales de tu stack local.",
      },
    ],
  }),
  component: Home,
});

// ---------- Derivaciones de live-data (funciones puras, reciben ld) ----------

// La actividad REAL de 7 días = suma de daily[].messages. El campo
// summary.messagesLast7d trae el contador de la VENTANA semanal de Claude Max
// (rate-limit), NO la actividad real — por eso la derivamos de daily[].
function messages7d(ld: any): number {
  const dl = Array.isArray(ld?.daily) ? ld.daily : [];
  if (dl.length === 0) return Number(ld?.summary?.messagesLast7d ?? 0);
  return dl.slice(-7).reduce((a: number, d: any) => a + (Number(d?.messages) || 0), 0);
}

// ---------- Operator Score ----------
// Un número que resume la salud del AI-OS. Componentes: frescura de memoria
// (30), ROI de suscripciones (40), actividad reciente (30). Fórmula EXACTA
// del v1 — "sin regalos: el score es 100% data medida". Ahora recibe `ld`
// como parámetro (cero globals congelables).
function computeOperatorScore(ld: any): {
  score: number;
  components: { label: string; value: number; max: number }[];
} {
  const stale = Number(ld?.memory?.stats?.stale ?? 0);
  const totalMem = Number(ld?.memory?.stats?.totalFiles ?? 0);

  // Salud de memoria = fracción FRESCA (usa el % `freshness` del aggregator
  // si está; si no, deriva de stale/total). Sin memoria indexada → 0.
  // Curva lineal (el ×3 viejo se eliminó a propósito — castigo inútil).
  const freshPct = Number.isFinite(ld?.memory?.stats?.freshness)
    ? Math.max(0, Math.min(1, ld.memory.stats.freshness / 100))
    : totalMem > 0
      ? 1 - stale / totalMem
      : 0;
  const memHealth = totalMem > 0 ? 30 * freshPct : 0;

  // ROI = valor extraído (equiv. mensual) vs lo que REALMENTE pagas en subs
  // detectadas (sin defaults ni padding inventado). Tope 10× = puntaje lleno.
  // Sin suscripción detectada → 0 (no se puede medir ROI sin costo conocido).
  const value7d = Number(ld?.summary?.valueExtracted7d ?? 0);
  const detectedSubs =
    Number(ld?.subscriptions?.claude?.monthlyPrice ?? 0) +
    Number(ld?.subscriptions?.chatgpt?.monthlyPrice ?? 0) +
    Number(ld?.subscriptions?.codex?.monthlyPrice ?? 0);
  const monthlyValue = value7d * (30 / 7);
  const roi = monthlyValue / Math.max(1, detectedSubs);
  const roiPts = detectedSubs > 0 ? 40 * Math.min(1, roi / 10) : 0;

  // Actividad = mensajes de los últimos 7 días (messages7d, de daily[] real).
  // Tope 2000/sem (~285/día = lleno), calibrado a un miembro muy activo.
  const recent = messages7d(ld);
  const activity = 30 * Math.min(1, recent / 2000);

  const score = Math.round(Math.max(0, Math.min(100, memHealth + roiPts + activity)));

  return {
    score,
    components: [
      { label: "Salud de memoria", value: Math.round(memHealth), max: 30 },
      { label: "ROI suscripciones", value: Math.round(roiPts), max: 40 },
      { label: "Actividad", value: Math.round(activity), max: 30 },
    ],
  };
}

// Convierte "3d ago" → "hace 3d" solo en display; el JSON subyacente queda
// en EN por compatibilidad con el aggregator — no "arreglar" el JSON.
function translateAgo(s: string | undefined | null): string {
  if (!s) return "—";
  return s
    .replace(/^just now$/i, "ahora mismo")
    .replace(/ ago$/, "")
    .replace(/^/, "hace ");
}

// Skills activas mínimas para el cálculo de ahorro (nombre + usos 7d).
// El ahorro SIEMPRE usa minutesFor() de la calibración real del usuario
// (motor-agentico.time-saved.v1) — default 0 → "$0" honesto hasta calibrar.
function activeSkillsFromLive(ld: any): { name: string; uses7d: number }[] {
  const live = ld?.skills?.active;
  if (!Array.isArray(live)) return [];
  return live.map((s: any) => ({
    name: String(s?.name || "/skill"),
    uses7d: Number(s?.uses7d) || 0,
  }));
}

// Parte 2 del onboarding: al consumir el sentinel just-installed se lanza
// el RECORRIDO guiado (reemplaza al confetti eliminado). Solo la primera
// vez — el gate es motor-agentico.tour-seen.v1; desde ⌘K se puede re-ver.
function startTourIfNew() {
  try {
    if (!window.localStorage.getItem(TOUR_SEEN_KEY)) {
      window.dispatchEvent(new CustomEvent(TOUR_EVENT));
    }
  } catch {
    /* localStorage off — sin tour automático */
  }
}

// El confetti de celebración post-instalación fue ELIMINADO por diseño —
// el sentinel just-installed se sigue
// consumiendo en los dos call-sites, solo que sin celebración visual.

const WELCOME_SEEN_KEY = "motor-agentico.welcome-seen.v1";
const OPERATOR_NAME_KEY = "motor-agentico.operator-name.v1";
const CELEBRATION_KEY_PREFIX = "motor-agentico.celebration.";

// ---------- AnimatedNumber (count-up post-mount, reduced-motion aware) ----------

function AnimatedNumber({
  value,
  format = (n) => Math.round(n).toLocaleString("es"),
  duration = 1.4,
}: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
}) {
  const reduceMotion = useReducedMotion();
  const motionValue = useMotionValue(reduceMotion ? value : 0);
  const display = useTransform(motionValue, (latest) => format(latest));

  useEffect(() => {
    if (reduceMotion) {
      motionValue.set(value);
      return;
    }
    const controls = animate(motionValue, value, { duration, ease: [0.16, 1, 0.3, 1] });
    return controls.stop;
  }, [value, motionValue, reduceMotion, duration]);

  return <motion.span>{display}</motion.span>;
}

// ---------- Welcome Ceremony (contrato sección 1 — one-time) ----------
//
// Corre UNA VEZ por navegador (key .welcome-seen.v1). Con reduced-motion se
// salta la ceremonia entera PERO igual marca la key como vista. Fail-open si
// localStorage está apagado. Restyle JARVIS: negro+dorado en vez del verde v1.

function WelcomeCeremony() {
  const reduceMotion = useReducedMotion();
  const [show, setShow] = useState(false);
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const seen = window.localStorage.getItem(WELCOME_SEEN_KEY);
      const operatorName = window.localStorage.getItem(OPERATOR_NAME_KEY);
      setName(operatorName);
      if (!seen) setShow(true);
    } catch {
      // localStorage off (ventana privada) — sin ceremonia, fail open
    }
  }, []);

  const dismiss = () => {
    try {
      window.localStorage.setItem(WELCOME_SEEN_KEY, "1");
    } catch {
      // ignore
    }
    setShow(false);
  };

  useEffect(() => {
    if (!show) return;
    const t = setTimeout(dismiss, 4500);
    return () => clearTimeout(t);
  }, [show]);

  if (reduceMotion) {
    // Si el usuario pidió menos movimiento saltamos la ceremonia, pero la
    // marcamos vista igual para que no re-aparezca si desactiva la preferencia.
    if (show) {
      try {
        window.localStorage.setItem(WELCOME_SEEN_KEY, "1");
      } catch {}
    }
    return null;
  }

  const firstName = (name ?? "").trim().split(/\s+/)[0] || null;

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          onClick={dismiss}
          className="fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center overflow-hidden"
          style={{
            background: "radial-gradient(ellipse at center, #16110a 0%, #0a0a08 55%, #050505 100%)",
            backdropFilter: "blur(8px)",
          }}
        >
          {/* Dot-grid dorado (firma Motor) */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-50"
            style={{
              backgroundImage:
                "radial-gradient(circle, rgba(245,179,1,0.15) 1.4px, transparent 1.4px)",
              backgroundSize: "14px 14px",
              backgroundPosition: "7px 7px",
            }}
          />
          {/* Halo dorado radial */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 60% 50% at 50% 50%, rgba(245,179,1,0.16) 0%, transparent 60%)",
            }}
          />
          {/* Partículas doradas drifting hacia arriba */}
          {Array.from({ length: 14 }).map((_, i) => (
            <span
              key={i}
              aria-hidden
              className="welcome-particle"
              style={{
                left: `${(i * 7 + 5) % 95}%`,
                animationDelay: `${(i * 0.35) % 4}s`,
                animationDuration: `${6 + (i % 3) * 2}s`,
              }}
            />
          ))}

          <motion.img
            src={imperioLogo}
            alt="Motor Agéntico"
            className="relative mb-8 h-28 w-28 object-contain md:h-36 md:w-36"
            initial={{ opacity: 0, scale: 0.5, rotate: -8, y: 20 }}
            animate={{ opacity: 1, scale: 1, rotate: 0, y: 0 }}
            transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}
            style={{
              filter:
                "drop-shadow(0 0 32px rgba(245,179,1,0.45)) drop-shadow(0 8px 24px rgba(245,179,1,0.3))",
            }}
          />

          <motion.h1
            className="font-display relative mb-3 px-6 text-center text-3xl font-bold tracking-tight text-foreground md:text-5xl"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.7 }}
          >
            Bienvenido al Imperio.
          </motion.h1>

          <motion.p
            className="relative px-6 text-center text-base md:text-lg"
            style={{ color: "color-mix(in oklab, var(--gold) 85%, transparent)" }}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 1.0 }}
          >
            {firstName ? `Imperial, ${firstName}.` : "Tu motor agéntico está listo."}
          </motion.p>

          <motion.div
            className="absolute inset-x-0 bottom-10 text-center font-mono text-[10px] uppercase tracking-[0.28em] text-muted-foreground/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 2.2 }}
          >
            Toca para continuar
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------- Savings Celebration (contrato sección 2 — toast diaria) ----------
//
// GATE DE HONESTIDAD RESUELTO POR BENJA: solo dispara con savedDollars >= 1 —
// el fallback $87/$65 fue ELIMINADO el 2026-06-02, cero números fabricados,
// NO reintroducir. Gate diario vía motor-agentico.celebration.<YYYY-MM-DD>.

function SavingsCelebration({
  savedDollars,
  savedMinutes,
  topSkillName,
}: {
  savedDollars: number;
  savedMinutes: number;
  topSkillName?: string;
}) {
  const reduceMotion = useReducedMotion();
  // Lazy init: leemos localStorage durante el primer render para decidir si
  // empezar visible. Evita el problema de StrictMode + re-renders de
  // useLiveData que cancelaban el timer antes de disparar. No causa mismatch
  // de hidratación porque el render de la card además exige canShow, y
  // savedDollars llega recién post-fetch (primer render siempre $0).
  const [show, setShow] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      const today = new Date();
      const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      const seen = window.localStorage.getItem(CELEBRATION_KEY_PREFIX + todayKey);
      return !seen;
    } catch {
      return false;
    }
  });

  const canShow = savedDollars >= 1;

  const dismiss = () => {
    try {
      const today = new Date();
      const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      window.localStorage.setItem(CELEBRATION_KEY_PREFIX + todayKey, "1");
    } catch {}
    setShow(false);
  };

  // El timer (que quema el gate diario) solo corre si la card efectivamente
  // se renderiza — mismas condiciones que el render de abajo.
  useEffect(() => {
    if (!show || !canShow || reduceMotion) return;
    const t = setTimeout(dismiss, 7000);
    return () => clearTimeout(t);
  }, [show, canShow, reduceMotion]);

  const message =
    savedDollars >= 500
      ? "Día épico."
      : savedDollars >= 200
        ? "Buen día, Imperial."
        : savedDollars >= 50
          ? "Tu motor sigue rindiendo."
          : "Sumando minutos.";

  return (
    <AnimatePresence>
      {show && canShow && !reduceMotion && (
        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 30, scale: 0.92 }}
          transition={{ type: "spring", stiffness: 320, damping: 26 }}
          className="fixed right-6 bottom-6 z-[90] w-[320px] cursor-pointer"
          onClick={dismiss}
        >
          <div
            className="j-card-corner relative overflow-hidden rounded-xl border backdrop-blur-[3px]"
            style={{
              background: "linear-gradient(135deg, rgba(22,17,4,0.95) 0%, rgba(10,8,2,0.97) 100%)",
              borderColor: "color-mix(in oklab, var(--gold) 45%, transparent)",
              boxShadow: "0 24px 60px -20px rgba(245,179,1,0.45)",
            }}
          >
            {/* Halo dorado sutil */}
            <div
              aria-hidden
              className="pointer-events-none absolute -top-16 -left-12 h-32 w-32 rounded-full opacity-40 blur-3xl"
              style={{ background: "var(--gold)" }}
            />
            {/* Micro-confetti dorado */}
            {Array.from({ length: 8 }).map((_, i) => (
              <motion.span
                key={i}
                aria-hidden
                className="absolute rounded-sm"
                style={{
                  width: 4,
                  height: 6,
                  left: `${10 + i * 12}%`,
                  top: "50%",
                  background: i % 2 === 0 ? "#FFD400" : "#F5B301",
                  pointerEvents: "none",
                }}
                initial={{ y: 0, opacity: 1, rotate: 0 }}
                animate={{ y: -120, opacity: 0, rotate: 360 + i * 30 }}
                transition={{ duration: 1.2 + (i % 3) * 0.2, delay: i * 0.04, ease: "easeOut" }}
              />
            ))}

            <div className="relative p-4">
              <div className="mb-2 flex items-start justify-between gap-3">
                <HudTag color="color-mix(in oklab, var(--gold) 85%, transparent)">
                  Tu motor hoy
                </HudTag>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    dismiss();
                  }}
                  className="-mt-1 -mr-1 text-muted-foreground transition-colors hover:text-foreground"
                  aria-label="Cerrar"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mb-1.5 flex items-baseline gap-2">
                <div className="font-display text-3xl leading-none font-bold tabular-nums text-gold">
                  $<AnimatedNumber value={Math.round(savedDollars)} />
                </div>
                <div className="text-[11px] text-muted-foreground">ahorrados este mes</div>
              </div>
              <div className="text-[11px] leading-relaxed text-muted-foreground/85">
                <span className="text-foreground">{message}</span> {formatHours(savedMinutes)}{" "}
                ahorrados
                {topSkillName ? (
                  <>
                    {" · top: "}
                    <code className="font-mono text-[10px] text-foreground/85">
                      /{topSkillName}
                    </code>
                  </>
                ) : null}
                .
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------- Globo de partículas (canvas decorativo detrás del reactor) ----------
//
// Port del draw() del prototipo (esfera fibonacci de 560 puntos + sweep
// verde). Disciplina de canvas (regla 7): 1 solo rAF, cleanup al desmontar,
// pausa con document.hidden y prefers-reduced-motion congela la rotación
// (frame estático). DPR cap 2. Puntos deterministas (fibonacci, sin random).

function CoreGlobeCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    let W = 0;
    let H = 0;
    const resize = () => {
      const r = cv.parentElement?.getBoundingClientRect();
      if (!r) return;
      W = cv.width = Math.max(1, Math.round(r.width * DPR));
      H = cv.height = Math.max(1, Math.round(r.height * DPR));
    };
    resize();

    // Esfera fibonacci determinista (mismos 560 puntos del prototipo).
    const N = 560;
    const pts: [number, number, number][] = [];
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const rr = Math.sqrt(1 - y * y);
      const th = Math.PI * (3 - Math.sqrt(5)) * i;
      pts.push([Math.cos(th) * rr, y, Math.sin(th) * rr]);
    }

    let rot = 0;
    let raf = 0;
    const frozen = prefersReducedMotion();

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      const cx = W / 2;
      const cy = H / 2;
      const R = Math.min(W, H) * 0.3;
      const proj = pts.map(([x, y, z]) => {
        const X = x * Math.cos(rot) - z * Math.sin(rot);
        const Z = x * Math.sin(rot) + z * Math.cos(rot);
        const s = 1 / (1.8 - Z * 0.55);
        return [cx + X * R * s, cy + y * R * s, Z, s] as const;
      });
      for (let i = 0; i < proj.length; i += 7) {
        for (let j = i + 1; j < Math.min(i + 9, proj.length); j++) {
          const a = proj[i];
          const b = proj[j];
          if (a[2] < -0.2 || b[2] < -0.2) continue;
          const dx = a[0] - b[0];
          const dy = a[1] - b[1];
          if (dx * dx + dy * dy > (R * 0.42) ** 2) continue;
          ctx.strokeStyle = `rgba(255,178,62,${0.05 * Math.min(a[3], b[3])})`;
          ctx.lineWidth = DPR * 0.6;
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
        }
      }
      for (const [x, y, z] of proj) {
        const d = (z + 1) / 2;
        ctx.fillStyle = `rgba(255,${160 + Math.floor(d * 60)},${40 + Math.floor(d * 40)},${0.25 + d * 0.6})`;
        ctx.beginPath();
        ctx.arc(x, y, DPR * (0.6 + d * 1.6), 0, 7);
        ctx.fill();
      }
      // Sweep radar verde
      const sweep = rot * 2.2;
      const SR = Math.min(W, H) * 0.34;
      const g = ctx.createLinearGradient(
        cx,
        cy,
        cx + Math.cos(sweep) * SR,
        cy + Math.sin(sweep) * SR,
      );
      g.addColorStop(0, "rgba(54,217,138,.42)");
      g.addColorStop(1, "rgba(54,217,138,0)");
      ctx.strokeStyle = g;
      ctx.lineWidth = DPR * 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(sweep) * SR, cy + Math.sin(sweep) * SR);
      ctx.stroke();
    };

    const loop = () => {
      rot += 0.0016;
      draw();
      raf = requestAnimationFrame(loop);
    };
    const start = () => {
      if (frozen) {
        draw(); // frame único estático — la rotación queda congelada
        return;
      }
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    };
    const stop = () => cancelAnimationFrame(raf);

    // Pausa explícita cuando la pestaña no está visible.
    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };
    const onResize = () => {
      resize();
      if (frozen) draw();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("resize", onResize);
    start();

    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full" />;
}

// ---------- Métrica orbital del reactor ----------

function OrbitStat({
  k,
  v,
  tone = "cream",
  sub,
  title,
  style,
  delay,
}: {
  k: string;
  v: string;
  tone?: "gold" | "green" | "cream";
  sub?: string;
  title?: string;
  style: CSSProperties;
  delay?: string;
}) {
  const color =
    tone === "gold" ? "var(--gold)" : tone === "green" ? "var(--ok)" : "var(--foreground)";
  return (
    <div
      className="j-float absolute z-[6] text-center"
      style={{ ...style, animationDelay: delay }}
      title={title}
    >
      <div className="font-mono text-[10px] uppercase tracking-[2px] text-muted-foreground">
        {k}
      </div>
      <div
        className="font-display text-[22px] font-bold tabular-nums md:text-[26px]"
        style={{ color }}
      >
        {v}
      </div>
      {sub ? (
        <div className="font-mono text-[9px] tracking-wider text-muted-foreground">{sub}</div>
      ) : null}
    </div>
  );
}

// ---------- Centro: arc reactor + score + orbitales ----------

function ReactorCore({
  score,
  components,
  streak,
  orbitals,
}: {
  score: number;
  components: { label: string; value: number; max: number }[];
  streak: number;
  orbitals: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // Contenedor del botón+popover: los listeners de cierre (click fuera /
  // Escape) solo viven mientras open — cleanup al cerrar o desmontar.
  const breakdownRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (breakdownRef.current && !breakdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);
  const scoreLabel =
    score >= 80 ? "Excelente" : score >= 60 ? "Saludable" : score >= 40 ? "Pasable" : "A trabajar";

  return (
    <div className="relative flex h-full min-h-[420px] w-full items-center justify-center">
      {/* Logo Imperio como marca de agua (prototipo: opacity .05) */}
      <img
        src={imperioLogo}
        alt=""
        aria-hidden
        className="pointer-events-none absolute w-[min(40vh,360px)] opacity-5"
        style={{ filter: "drop-shadow(0 0 30px rgba(245,179,1,0.4))" }}
      />
      <CoreGlobeCanvas />

      <div
        className="relative flex items-center justify-center"
        style={{ width: "min(84vw, 56vh, 460px)", aspectRatio: "1" }}
      >
        {/* Anillos del reactor — port del prototipo (líneas 179-190) */}
        <svg
          viewBox="0 0 400 400"
          className="absolute inset-0 h-full w-full overflow-visible"
          aria-hidden
        >
          <defs>
            <linearGradient id="reactor-cy" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#FFD400" />
              <stop offset="1" stopColor="#6b4e0a" />
            </linearGradient>
          </defs>
          <circle
            className="j-spin-m"
            cx="200"
            cy="200"
            r="190"
            fill="none"
            stroke="url(#reactor-cy)"
            strokeWidth="1"
            strokeDasharray="2 8"
            opacity="0.55"
          />
          <circle
            cx="200"
            cy="200"
            r="168"
            fill="none"
            stroke="#FFD400"
            strokeWidth="1"
            opacity="0.25"
          />
          <g className="j-spin-s">
            <circle
              cx="200"
              cy="200"
              r="150"
              fill="none"
              stroke="#FFB23E"
              strokeWidth="2"
              strokeDasharray="90 30 50 30 70 30"
              opacity="0.8"
            />
          </g>
          <g className="j-spin-f">
            <circle
              cx="200"
              cy="200"
              r="128"
              fill="none"
              stroke="#FFD400"
              strokeWidth="3"
              strokeDasharray="4 14"
              opacity="0.7"
            />
          </g>
          <circle
            cx="200"
            cy="200"
            r="108"
            fill="none"
            stroke="#FFD400"
            strokeWidth="1"
            opacity="0.4"
          />
          <g className="j-spin-m">
            <line x1="200" y1="20" x2="200" y2="44" stroke="#FFB23E" strokeWidth="2" />
            <line x1="200" y1="356" x2="200" y2="380" stroke="#FFB23E" strokeWidth="2" />
            <line x1="20" y1="200" x2="44" y2="200" stroke="#FFD400" strokeWidth="2" />
            <line x1="356" y1="200" x2="380" y2="200" stroke="#FFD400" strokeWidth="2" />
          </g>
        </svg>

        {/* Glow respirando */}
        <div
          aria-hidden
          className="j-breathe absolute z-[1] h-[200px] w-[200px] rounded-full"
          style={{
            background: "radial-gradient(circle, rgba(255,178,62,.22), transparent 65%)",
            filter: "blur(6px)",
          }}
        />

        {/* Lectura central: OPERATOR SCORE real con count-up */}
        <div ref={breakdownRef} className="relative z-[5] text-center">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="cursor-pointer transition-transform hover:scale-[1.02] active:scale-[0.98]"
            title="Tu score · clic para ver cómo se calcula"
            aria-expanded={open}
          >
            <div className="mb-1.5 font-mono text-[11px] uppercase tracking-[3px] text-gold">
              Operator score
            </div>
            {/* leading 1.05 (no 0.9): los glifos de Orbitron desbordan la caja
                de línea y con menos aire las filas vecinas se montan encima. */}
            <div
              className="font-display leading-[1.05] font-black tabular-nums text-foreground"
              style={{
                fontSize: "clamp(48px, 11vh, 88px)",
                textShadow: "0 0 30px rgba(255,178,62,.55), 0 0 60px rgba(255,178,62,.25)",
              }}
            >
              <AnimatedNumber value={score} />
            </div>
            <div className="mt-1.5 text-[14px] font-semibold uppercase tracking-[2px] text-gold">
              <span className="text-muted-foreground">/100 · </span>
              {scoreLabel}
            </div>
          </button>
          {/* Core-tag: SOLO la racha real (sin rangos ni top %, por diseño) */}
          {streak >= 1 ? (
            <div className="mt-2 font-mono text-[10px] tracking-[2px] uppercase text-muted-foreground">
              Racha {streak} {streak === 1 ? "día" : "días"}
            </div>
          ) : null}

          {/* Desglose de los 3 componentes al click (contrato sección 7) */}
          {open && (
            <div
              className="j-card-corner absolute top-full left-1/2 z-30 mt-3 w-72 -translate-x-1/2 rounded-[10px] border p-4 text-left backdrop-blur-[6px]"
              style={{
                background: "rgba(10,8,2,0.92)",
                borderColor: "color-mix(in oklab, var(--gold) 35%, transparent)",
                boxShadow: "0 12px 40px rgba(0,0,0,0.6)",
              }}
            >
              <div className="mb-3 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                Cómo se calcula tu score
              </div>
              <div className="space-y-2.5">
                {components.map((c) => (
                  <div key={c.label}>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-foreground/85">{c.label}</span>
                      <span className="font-mono tabular-nums text-muted-foreground">
                        {c.value} / {c.max}
                      </span>
                    </div>
                    <HudBar pct={(c.value / c.max) * 100} label={c.label} />
                  </div>
                ))}
              </div>
              <div
                className="mt-3 border-t pt-3 text-[10px] leading-relaxed text-muted-foreground"
                style={{ borderColor: "var(--line)" }}
              >
                El score sale del último escaneo local — salud de memoria, ROI vs. tus suscripciones
                detectadas y volumen reciente de mensajes. Re-ejecuta{" "}
                <code className="text-foreground/80">bun run aggregate</code> para actualizarlo.
              </div>
            </div>
          )}
        </div>

        {orbitals}
      </div>
    </div>
  );
}

// ---------- NowWorkingOn (contrato sección 8) ----------

function NowWorkingOn({ ld }: { ld: any }) {
  const projects = ld?.recentProjects;
  const top = Array.isArray(projects) && projects.length > 0 ? projects[0] : null;
  if (!top) return null;
  // Gate de honestidad: si la última actividad fue hace más de una hora, el
  // pulso esmeralda miente — dot ámbar ESTÁTICO. "Actualmente en" sigue
  // apuntando al proyecto más reciente, pero el dot deja de afirmar presencia
  // en vivo. (Date.now() acá es seguro: este componente solo renderiza
  // post-fetch de live-data, nunca en el primer render hidratado.)
  const lastMs = Number(top.lastActiveMs);
  const isLive = Number.isFinite(lastMs) && lastMs > 0 && Date.now() - lastMs < 60 * 60 * 1000;
  const dotColor = isLive ? "var(--ok)" : "var(--hud-orange)";
  return (
    <div className="mt-3 mb-1 inline-flex items-center gap-2 font-mono text-[10.5px] tabular-nums text-muted-foreground">
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${isLive ? "j-pulse" : ""}`}
        style={{ background: dotColor, boxShadow: `0 0 8px ${dotColor}` }}
      />
      <span className="text-muted-foreground/70">Actualmente en</span>
      <span className="max-w-[18ch] truncate text-foreground/90" title={top.displayName ?? top.key}>
        {top.displayName ?? top.key}
      </span>
      <span className="text-muted-foreground/40">·</span>
      {/* "hace X" EN VIVO desde el epoch (mismo reloj que el gate del dot) —
          el string lastActiveAgo del escaneo queda congelado y miente
          ("hace 0m" con dot ámbar). Fallback traducido solo si no hay epoch. */}
      <span>
        {Number.isFinite(lastMs) && lastMs > 0
          ? agoFromMs(lastMs)
          : translateAgo(top.lastActiveAgo)}
      </span>
      {Number.isFinite(top.sessions) && (
        <>
          <span className="text-muted-foreground/40">·</span>
          <span>
            {top.sessions} {top.sessions === 1 ? "sesión" : "sesiones"}
          </span>
        </>
      )}
    </div>
  );
}

// ---------- AtencionAhora (contrato sección 14) ----------
//
// Cero estado nuevo: reusa useLiveData + useStreak. 3 señales reales:
// Sueño (→ /dream, la capa nueva) · racha · pulso de actividad (→ /activity).

function AtencionAhora() {
  const live = useLiveData();
  const streak = useStreak();
  const dreamN = validPrescriptionCount(live?.dream?.prescriptions);
  const last7 = messages7d(live);
  const projects = Number(live?.summary?.projectsTracked ?? 0);

  type Item = {
    act?: boolean;
    Icon: ComponentType<{ className?: string }>;
    t: string;
    d: string;
    to?: string;
  };
  const items: Item[] = [
    dreamN > 0
      ? {
          act: true,
          Icon: Sparkles,
          t: `El Sueño tiene ${dreamN} mejora${dreamN === 1 ? "" : "s"} lista${dreamN === 1 ? "" : "s"}`,
          d: "esperando tu revisión",
          to: "/dream",
        }
      : {
          Icon: Clock,
          t: "El Sueño está esperando despertar",
          d: "activa la cadencia en la capa Sueño",
          to: "/dream",
        },
    {
      Icon: TrendingUp,
      t: `${streak} día${streak === 1 ? "" : "s"} activo${streak === 1 ? "" : "s"}`,
      d: streak >= 1 ? "racha activa · sigue abriendo Motor" : "abre Motor para arrancar tu racha",
    },
    {
      Icon: ActivityIcon,
      t: `${last7.toLocaleString("es")} turno${last7 === 1 ? "" : "s"} esta semana`,
      d: `${projects} proyecto${projects === 1 ? "" : "s"} con actividad`,
      to: "/activity",
    },
  ];

  return (
    <div className="mt-5">
      <HudTag className="mb-2 block">// atención ahora</HudTag>
      <div className="flex flex-col gap-2">
        {items.map((it, i) => {
          const inner = (
            <>
              <div
                className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[7px]"
                style={{
                  background: it.act
                    ? "color-mix(in oklab, var(--gold) 10%, transparent)"
                    : "rgba(255,255,255,0.04)",
                  color: it.act ? "var(--gold)" : "var(--muted-foreground)",
                }}
              >
                <it.Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium text-foreground">{it.t}</div>
                <div className="truncate text-[11px] text-muted-foreground">{it.d}</div>
              </div>
              {it.to && (
                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-gold" />
              )}
            </>
          );
          const style: CSSProperties = {
            background: "var(--hud-panel)",
            borderColor: "var(--line)",
            borderLeftWidth: 3,
            borderLeftColor: it.act ? "var(--gold)" : "var(--line)",
          };
          const cls =
            "group flex items-center gap-3 rounded-[9px] border px-3 py-2.5 no-underline transition-colors hover:border-gold";
          return it.to ? (
            <Link key={i} to={it.to} className={cls} style={style}>
              {inner}
            </Link>
          ) : (
            <div key={i} className={cls} style={style}>
              {inner}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Tiles de capas (nada queda huérfano tras la redistribución) ----------

function LayerTiles({
  costSignal,
  memSignal,
  dreamSignal,
}: {
  costSignal: string;
  memSignal: string;
  dreamSignal: string;
}) {
  const tiles: { to: string; ic: string; name: string; signal: string }[] = [
    { to: "/costo", ic: "$", name: "Costo", signal: costSignal },
    { to: "/memory", ic: "✦", name: "Memoria", signal: memSignal },
    { to: "/dream", ic: "☾", name: "Sueño", signal: dreamSignal },
    { to: "/agents", ic: "⌬", name: "Agentes", signal: "quién está despierto" },
  ];
  return (
    <div className="mt-5">
      <HudTag className="mb-2 block">// capas</HudTag>
      <div className="grid grid-cols-2 gap-2">
        {tiles.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            className="group rounded-[9px] border px-3 py-2.5 no-underline transition-colors hover:border-gold"
            style={{ background: "var(--hud-panel)", borderColor: "var(--line)" }}
          >
            <div className="flex items-center gap-2">
              <span className="font-display text-[15px] text-gold">{t.ic}</span>
              <span className="text-[12px] font-semibold uppercase tracking-wider text-foreground">
                {t.name}
              </span>
              <ArrowUpRight className="ml-auto h-3.5 w-3.5 text-muted-foreground/50 transition-colors group-hover:text-gold" />
            </div>
            <div className="mt-1 truncate font-mono text-[10px] tracking-wider text-muted-foreground">
              {t.signal}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

// ---------- Nudge de onboarding (contrato sección 4 — no bloqueante) ----------

function SetupNudge({ onConfigure, onLater }: { onConfigure: () => void; onLater: () => void }) {
  return (
    <div
      className="fixed top-16 left-1/2 z-[60] flex w-[min(92vw,640px)] -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 backdrop-blur-[6px]"
      style={{
        background: "rgba(22,17,4,0.92)",
        borderColor: "color-mix(in oklab, var(--gold) 40%, transparent)",
        boxShadow: "0 12px 40px rgba(0,0,0,0.5)",
      }}
    >
      <div className="flex min-w-0 items-center gap-3">
        <Sparkles className="h-4 w-4 shrink-0 text-gold" />
        <p className="min-w-0 text-sm text-foreground/90">
          <span className="font-semibold">Bienvenido a tu Motor.</span> Personalízalo en 90 segundos
          — tu nombre y tu tarifa por hora para que el ROI sea el tuyo.
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          onClick={onConfigure}
          className="rounded-md px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90"
          style={{ background: "var(--gold)", color: "#1a1304" }}
        >
          Configurar
        </button>
        <button
          onClick={onLater}
          className="px-2 py-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          Después
        </button>
      </div>
    </div>
  );
}

// ---------- Página ----------

// ---------- Saludo por hora (contrato v1 GreetingHeadline → destino v2: Vista) ----------
//
// La hora local es SSR-unsafe: se computa post-mount en un effect y el
// primer render (server + primer cliente) va SIN saludo — cero mismatch.
// Misma lógica horaria v1: <5 "Desvelado", <12 "Buenos días", <18 "Buenas
// tardes", resto "Buenas noches".

function HourGreeting() {
  const [greeting, setGreeting] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    const h = new Date().getHours();
    setGreeting(
      h < 5 ? "Desvelado" : h < 12 ? "Buenos días" : h < 18 ? "Buenas tardes" : "Buenas noches",
    );
    try {
      setName(window.localStorage.getItem(OPERATOR_NAME_KEY));
    } catch {
      // localStorage off — saludo sin nombre
    }
  }, []);

  if (!greeting) return null;
  const firstName = (name ?? "").trim().split(/\s+/)[0] || null;
  return (
    <p className="mb-3 font-display text-[15px] font-bold text-foreground">
      {greeting}
      {firstName ? `, ${firstName}` : ""}.
    </p>
  );
}

export function Home({ forceSetupModal = false }: { forceSetupModal?: boolean } = {}) {
  const ld = useLiveData();
  const streak = useStreak();
  const { rate, minutesFor } = useTimeSaved();
  const { getPrice } = usePriceOverrides();
  const { override: planOverride } = usePlanOverride();

  // Gates de estado de datos (los badges visibles viven en el topbar del
  // shell; acá solo alimentan el onboarding data-aware).
  const isDemoData = ld?.isExample === true && ld?.__loading !== true;
  const hasRealActivity = !isDemoData && Number(ld?.summary?.totalAssistantMessages ?? 0) > 0;
  const liveLoading = ld?.__loading === true;

  // ── Onboarding (contrato sección 27 — LITERAL del v1) ──────────────────
  // Modal sobre el dashboard, NUNCA navigate/redirect (eliminó la clase
  // entera de "loop bugs"). El wizard NO se auto-abre solo porque localStorage
  // esté vacío; solo abre por (1) /setup → forceSetupModal, o (2) el marker
  // one-shot de /__just-installed en cold start.
  const [showSetupModal, setShowSetupModal] = useState<boolean>(() => forceSetupModal);
  const [justInstalled, setJustInstalled] = useState(false);
  const [showSetupNudge, setShowSetupNudge] = useState(false);

  // /__just-installed es DESTRUCTIVO: el middleware lee y borra el marker
  // ~/.motor-agentico/show-wizard en el primer GET. Un solo fetch, con guard.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/__just-installed");
        if (!res.ok || cancelled) return;
        const j = await res.json();
        if (j?.justInstalled) setJustInstalled(true);
      } catch {
        /* dev server sin el endpoint — ignorar */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Bifurcación data-aware: miembro CON data real → nudge no-bloqueante (no
  // taparle el "wow" de sus números con un formulario); cold start → wizard.
  // Espera a que live-data resuelva (liveLoading) antes de decidir.
  useEffect(() => {
    if (forceSetupModal || !justInstalled || liveLoading) return;
    let configured = false;
    try {
      configured = !!window.localStorage.getItem("motor-agentico-config");
    } catch {
      /* localStorage off — best effort */
    }
    if (configured) return; // ya configurado: ni nudge ni wizard
    if (hasRealActivity) {
      setShowSetupNudge(true);
    } else {
      setShowSetupModal(true);
    }
  }, [forceSetupModal, justInstalled, liveLoading, hasRealActivity]);

  // Cierra el modal si el config aparece (el Save del wizard escribe
  // motor-agentico-config síncrono antes de desmontar) y dispara el confeti
  // si estaba el sentinel just-installed.
  useEffect(() => {
    if (forceSetupModal) {
      setShowSetupModal(true);
      return;
    }
    let cancelled = false;

    const checkConfigured = () => {
      if (typeof window === "undefined") return;
      let configured = false;
      try {
        configured = !!window.localStorage.getItem("motor-agentico-config");
      } catch (err) {
        console.warn("[home] localStorage config check failed:", err);
      }
      if (cancelled) return;
      if (configured) {
        setShowSetupModal(false);
        // El sentinel just-installed se consume igual (contrato con el wizard)
        // pero SIN confetti al cerrar el onboarding (decisión de producto).
        try {
          if (window.localStorage.getItem("motor-agentico-just-installed")) {
            window.localStorage.removeItem("motor-agentico-just-installed");
            startTourIfNew();
          }
        } catch (err) {
          console.warn("[home] just-installed marker check failed:", err);
        }
      }
    };

    checkConfigured();
    return () => {
      cancelled = true;
    };
  }, [forceSetupModal]);

  const handleSetupClose = useCallback(() => {
    setShowSetupModal(false);
    // Solo el Save del wizard escribe motor-agentico-config; cerrar con la X
    // escribe -dismissed ("déjame en paz"). El wizard vuelve solo vía /setup.
    try {
      if (typeof window !== "undefined" && !window.localStorage.getItem("motor-agentico-config")) {
        window.localStorage.setItem("motor-agentico-config-dismissed", "1");
      }
    } catch {
      /* localStorage no disponible — best effort */
    }
    // Consumir el sentinel just-installed (contrato con el wizard). Sin
    // confetti: la celebración al cerrar el onboarding se eliminó por diseño.
    try {
      if (
        typeof window !== "undefined" &&
        window.localStorage.getItem("motor-agentico-just-installed")
      ) {
        window.localStorage.removeItem("motor-agentico-just-installed");
        startTourIfNew();
      }
    } catch (err) {
      console.warn("[home] just-installed marker cleanup failed:", err);
    }
  }, []);

  // ── Derivaciones reales (cero globals — todo desde el ld de este render) ──
  const operatorScore = computeOperatorScore(ld);
  const msgs7d = messages7d(ld);

  // Gasto plano mensual = suscripciones DETECTADAS (OpenRouter es
  // pay-as-you-go, no entra). 0 detectadas → el orbital muestra "—" honesto.
  // Denominador IDÉNTICO al de /share y al SpendStrip: respeta los
  // price-overrides del usuario con los MISMOS slugs (Claude "anthropic",
  // ChatGPT+Codex "openai") — si diverge, el ROI cambia entre páginas
  // (bug de contrato ya arreglado una vez en v1).
  const subs = ld?.subscriptions ?? {};
  const claudeSub = subs?.claude;
  const claudeDetected =
    !!claudeSub &&
    (Number(claudeSub?.credCount ?? 0) > 0 || claudeSub?.authMode === "oauth" || claudeSub?.plan);
  const chatgptPresent = subs?.chatgpt?.hasOauth || subs?.chatgpt?.present;
  const codexSub = subs?.codex;
  const flatMonthlySpend =
    (claudeDetected
      ? (getPrice("anthropic", claudeDetectedMonthly(claudeSub, planOverride)) ?? 0)
      : 0) +
    (chatgptPresent
      ? (getPrice(
          "openai",
          Number.isFinite(subs?.chatgpt?.monthlyPrice) ? subs.chatgpt.monthlyPrice : null,
        ) ?? 0)
      : 0) +
    (codexSub?.present
      ? (getPrice(
          "openai",
          Number.isFinite(codexSub?.monthlyPrice) && codexSub.monthlyPrice > 0
            ? codexSub.monthlyPrice
            : null,
        ) ?? 0)
      : 0) +
    // Gemini y Perplexity: sin precio detectable — suman solo cuando el
    // usuario definió el suyo con el lápiz (mismos slugs que /costo y /share).
    (subs?.gemini?.present ? (getPrice("googlegemini", null) ?? 0) : 0) +
    (subs?.perplexity?.present ? (getPrice("perplexity", null) ?? 0) : 0);

  // Equivalente API de los últimos 28 días — ventana REAL del daily[] (el
  // fix documentado del "$102 falso": nunca extrapolar multiplicando ×4).
  const daily: any[] = Array.isArray(ld?.daily) ? ld.daily : [];
  const monthSpend = daily.slice(-28).reduce((a: number, d: any) => a + (Number(d?.cost) || 0), 0);
  // ROI solo si ambos lados existen — sin costo conocido no se puede medir.
  const roi = flatMonthlySpend > 0 && monthSpend > 0 ? monthSpend / flatMonthlySpend : null;

  // Ahorro mensual por skills: usos reales 7d escalados con runsIn("month") ×
  // la calibración del usuario (minutesFor). Sin calibrar → $0 honesto.
  const skills = activeSkillsFromLive(ld);
  const skillsConfigured = skills.some((s) => minutesFor(s.name) > 0);
  const savedMonth = skills.reduce(
    (a, s) => {
      const mins = runsIn(s.uses7d, "month") * minutesFor(s.name);
      return { minutes: a.minutes + mins, dollars: a.dollars + (mins / 60) * rate };
    },
    { minutes: 0, dollars: 0 },
  );

  const skillsActiveCount = Array.isArray(ld?.skills?.active) ? ld.skills.active.length : 0;
  const memFiles = Number(ld?.memory?.stats?.totalFiles ?? 0);
  const projectsTracked = Number(ld?.summary?.projectsTracked ?? 0);
  const dreamN = validPrescriptionCount(ld?.dream?.prescriptions);

  // Celebración: SOLO ahorro real (gate savedDollars >= 1 dentro del
  // componente — cero números fabricados, contrato sección 2).
  const celebrationDollars = Math.round(savedMonth.dollars);
  const celebrationMinutes = Math.round(savedMonth.minutes);
  const topSkill = skills[0]?.name?.replace(/^\//, "") || undefined;

  // ── Orbitales del reactor (todos reales, con sus gates) ────────────────
  const orbitals = (
    <>
      <OrbitStat
        k="Gasto IA · mes"
        v={flatMonthlySpend > 0 ? `$${Math.round(flatMonthlySpend).toLocaleString("es")}` : "—"}
        tone="gold"
        title={
          flatMonthlySpend > 0
            ? "Suma de tus suscripciones de IA detectadas"
            : "Aún no detectamos suscripciones de IA. Inicia sesión en Claude Code o ChatGPT y corre `bun run aggregate`."
        }
        style={{ top: "6%", left: "-2%" }}
      />
      <OrbitStat
        k="Tiempo ahorrado"
        v={skillsConfigured ? `$${Math.round(savedMonth.dollars).toLocaleString("es")}` : "$0"}
        tone="green"
        sub={
          skillsConfigured ? `${formatHours(savedMonth.minutes)} este mes` : "configura tus skills"
        }
        title={
          skillsConfigured
            ? "Ahorro mensual según tu calibración de minutos por skill y tu tarifa"
            : "Calibra los minutos que te ahorra cada skill en la capa Skills para medir esto"
        }
        style={{ top: "6%", right: "-2%" }}
        delay="1.5s"
      />
      {roi !== null ? (
        <OrbitStat
          k="ROI"
          // MISMO redondeo que /share (roiClean): ≥10× entero, <10× 1 decimal
          // — si diverge, el miembro ve dos ROI distintos del mismo dato.
          v={`${roi >= 10 ? Math.round(roi) : Number(roi.toFixed(1))}×`}
          tone="green"
          title="Equivalente API de tus últimos 28 días ÷ lo que pagas al mes en suscripciones"
          style={{ bottom: "4%", left: "0%" }}
          delay="3s"
        />
      ) : null}
      <OrbitStat
        k="Turnos · 7d"
        v={msgs7d.toLocaleString("es")}
        title="Turnos de asistente de tus últimos 7 días (actividad local real)"
        style={{ bottom: "4%", right: "0%" }}
        delay="2.2s"
      />
    </>
  );

  // ── Panel derecho: metrics con gates (cada fila SOLO si el dato existe) ──
  const anySignal =
    flatMonthlySpend > 0 ||
    skillsConfigured ||
    streak >= 1 ||
    skillsActiveCount > 0 ||
    memFiles > 0 ||
    projectsTracked > 0;

  const detail = (
    <>
      <HourGreeting />
      <DHead icon="◎">resumen del sistema</DHead>
      <DSub>Snapshot de tu stack local · 100% local · 0 telemetría</DSub>

      <Metric k="Operator score" v={`${operatorScore.score} / 100`} tone="gold" />
      <HudBar pct={operatorScore.score} label="Operator score" />
      {flatMonthlySpend > 0 ? (
        <Metric
          k="Gasto IA · mes"
          v={`$${Math.round(flatMonthlySpend).toLocaleString("es")}`}
          title="Suma de tus suscripciones detectadas"
        />
      ) : null}
      {skillsConfigured && savedMonth.dollars >= 1 ? (
        <Metric
          k="Ahorro skills · mes"
          v={`$${Math.round(savedMonth.dollars).toLocaleString("es")}`}
          tone="green"
          title={`${formatHours(savedMonth.minutes)} ahorradas este mes`}
        />
      ) : null}
      {streak >= 1 ? (
        <Metric k="Racha activa" v={`${streak} ${streak === 1 ? "día" : "días"}`} tone="gold" />
      ) : null}
      {skillsActiveCount > 0 ? <Metric k="Skills detectadas" v={skillsActiveCount} /> : null}
      {memFiles > 0 ? <Metric k="Memoria · archivos" v={memFiles.toLocaleString("es")} /> : null}
      {projectsTracked > 0 ? <Metric k="Proyectos" v={projectsTracked} /> : null}

      {/* Empty-state honesto con la instrucción exacta para salir de él */}
      {!anySignal ? (
        <div className="mt-3">
          <p className="text-[11.5px] leading-relaxed text-muted-foreground">
            Estas métricas se llenan con tu actividad real. Corre el escaneo local y recarga:
          </p>
          <HudCmd command="bun run aggregate" />
        </div>
      ) : null}

      <NowWorkingOn ld={ld} />
      <AtencionAhora />
      <LayerTiles
        costSignal={
          flatMonthlySpend > 0
            ? `$${Math.round(flatMonthlySpend).toLocaleString("es")}/mes`
            : "detalle de gasto"
        }
        memSignal={memFiles > 0 ? `${memFiles.toLocaleString("es")} archivos` : "mapa de memoria"}
        dreamSignal={
          dreamN > 0 ? `${dreamN} prescripcion${dreamN === 1 ? "" : "es"}` : "revisión diaria"
        }
      />
    </>
  );

  return (
    <>
      <WelcomeCeremony />
      <SavingsCelebration
        savedDollars={celebrationDollars}
        savedMinutes={celebrationMinutes}
        topSkillName={topSkill}
      />
      {showSetupModal && <SetupModal onClose={handleSetupClose} />}
      {showSetupNudge && (
        <SetupNudge
          onConfigure={() => {
            setShowSetupNudge(false);
            setShowSetupModal(true);
          }}
          onLater={() => setShowSetupNudge(false)}
        />
      )}
      <StageLayout
        centerLabel="Núcleo del operador"
        center={
          <ReactorCore
            score={operatorScore.score}
            components={operatorScore.components}
            streak={streak}
            orbitals={orbitals}
          />
        }
        detail={detail}
      />
    </>
  );
}
