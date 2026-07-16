/*
 * KPI bento de la capa Costo (sección 10 del contrato):
 *   - Gasto en IA (héroe): suscripción fija escalada al período + sparkline
 *     del costo diario REAL. Click → desglose (SpendExpansion). SIN delta:
 *     una suscripción plana no tiene tendencia real.
 *   - Tiempo ahorrado: $ de la calibración real (minutesFor × rate) o "$0"
 *     literal + "configurar" → link a /skills (la calibración vive allá en v2).
 *   - Actividad: turnos totales + píldora delta SOLO con ≥14 días reales y
 *     semana previa > 0 (si no, la píldora se omite — nunca un % falso).
 *
 * Gates de sparkline: sin actividad real o <2 puntos → línea plana al 40%
 * de opacidad. Nunca una onda sintética.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { DollarSign, TrendingDown, TrendingUp, Zap } from "lucide-react";
import { J, prefersReducedMotion } from "@/components/jarvis/palette";

/* Count-up honesto: primer render = valor final (SSR-consistente); anima
   solo cuando el valor CAMBIA post-mount y el usuario no pidió menos motion. */
function AnimatedNumber({ value, format }: { value: number; format?: (n: number) => string }) {
  const fmt = format ?? ((n: number) => Math.round(n).toLocaleString("es"));
  const [shown, setShown] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const from = prevRef.current;
    prevRef.current = value;
    if (from === value || prefersReducedMotion()) {
      setShown(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const dur = 900;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(from + (value - from) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <span className="tabular-nums">{fmt(shown)}</span>;
}

/* Sparkline suavizada (misma matemática de curvas que v1). series [] o de
   un solo punto → línea plana tenue: el gate lo decide el caller. */
function Spark({
  series,
  id,
  color,
  cumulative = false,
}: {
  series: number[];
  id: string;
  color: string;
  cumulative?: boolean;
}) {
  let data = series;
  if (cumulative && series.length > 0) {
    let acc = 0;
    data = series.map((v) => (acc += v));
  }
  return (
    <svg viewBox="0 0 200 90" className="h-full w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id={`${id}f`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.45" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}l`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor={color} stopOpacity="0.55" />
          <stop offset="100%" stopColor={color} stopOpacity="1" />
        </linearGradient>
      </defs>
      {data.length < 2 ? (
        <path
          d="M0,80 L200,80"
          stroke={`url(#${id}l)`}
          strokeWidth="2"
          fill="none"
          strokeOpacity="0.4"
        />
      ) : (
        (() => {
          const max = Math.max(...data, 1);
          const pts = data.map((v, i) => {
            const x = (i / (data.length - 1)) * 200;
            const y = 86 - (v / max) * 72;
            return [x, y] as [number, number];
          });
          const path = pts.reduce((acc, [x, y], i) => {
            if (i === 0) return `M${x},${y}`;
            const [px, py] = pts[i - 1];
            const cx = (px + x) / 2;
            return `${acc} C${cx},${py} ${cx},${y} ${x},${y}`;
          }, "");
          return (
            <>
              <path d={`${path} L200,90 L0,90 Z`} fill={`url(#${id}f)`} />
              <path
                d={path}
                stroke={`url(#${id}l)`}
                strokeWidth="2"
                fill="none"
                strokeLinecap="round"
              />
            </>
          );
        })()
      )}
    </svg>
  );
}

function DeltaPill({ delta }: { delta: number }) {
  const positive = delta >= 0;
  const Icon = positive ? TrendingUp : TrendingDown;
  return (
    <span
      className="inline-flex items-center gap-0.5 rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums"
      style={{
        background: positive
          ? "color-mix(in oklab, var(--ok) 12%, transparent)"
          : "color-mix(in oklab, var(--destructive) 12%, transparent)",
        color: positive ? "var(--ok)" : "var(--destructive)",
        border: positive
          ? "1px solid color-mix(in oklab, var(--ok) 35%, transparent)"
          : "1px solid color-mix(in oklab, var(--destructive) 35%, transparent)",
      }}
    >
      <Icon className="h-2.5 w-2.5" />
      {positive ? "+" : ""}
      {delta.toFixed(1)}%
    </span>
  );
}

/* Carcasa de tile estilo .card del handoff — acento izquierdo + corner
   bracket + glass. Es button/Link/div según interacción. */
function TileShell({
  onClick,
  to,
  active,
  accent,
  className = "",
  hoverLabel,
  children,
}: {
  onClick?: () => void;
  to?: string;
  active?: boolean;
  accent: string;
  className?: string;
  hoverLabel?: string;
  children: React.ReactNode;
}) {
  const base = `j-card-corner group relative flex flex-col overflow-hidden rounded-[10px] border p-4 text-left backdrop-blur-[3px] transition-[transform,border-color,box-shadow] duration-200 ${className}`;
  const style: React.CSSProperties = {
    background: "var(--hud-panel)",
    borderColor: active ? "var(--gold)" : "color-mix(in oklab, var(--gold) 20%, transparent)",
    boxShadow: active ? "0 6px 24px rgba(245,179,1,0.14)" : undefined,
  };
  const inner = (
    <>
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ background: accent }}
      />
      {hoverLabel ? (
        <span className="absolute top-2.5 right-6 font-mono text-[9px] tracking-[0.18em] text-muted-foreground/70 uppercase transition-colors group-hover:text-foreground">
          {hoverLabel}
        </span>
      ) : null}
      {children}
    </>
  );
  const interactive =
    "cursor-pointer hover:-translate-y-0.5 hover:border-gold hover:shadow-[0_6px_24px_rgba(245,179,1,0.14)]";
  if (to) {
    return (
      <Link to={to} className={`${base} ${interactive}`} style={style}>
        {inner}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${base} ${interactive} w-full`}
        style={style}
      >
        {inner}
      </button>
    );
  }
  return (
    <div className={base} style={style}>
      {inner}
    </div>
  );
}

function TileEyebrow({
  icon: Icon,
  children,
}: {
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2 font-mono text-[10px] tracking-[0.22em] text-muted-foreground uppercase">
      <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--gold)" }} />
      <span className="truncate">{children}</span>
    </div>
  );
}

export function SpendKpis({
  spendValue,
  spendSub,
  spendOpen,
  onToggleSpend,
  costSeries,
  savedConfigured,
  savedDollars,
  savedMinutesLabel,
  configuredCount,
  skillsDetected,
  savedSeries,
  activityTotal,
  activitySub,
  activityDelta,
  activitySeries,
}: {
  spendValue: number;
  spendSub: string;
  spendOpen: boolean;
  onToggleSpend: () => void;
  /** Costo diario real; [] cuando !hasRealActivity (gate del caller). */
  costSeries: number[];
  savedConfigured: boolean;
  savedDollars: number;
  savedMinutesLabel: string;
  configuredCount: number;
  skillsDetected: number;
  /** Runs diarios reales; [] sin calibración o sin actividad (gate del caller). */
  savedSeries: number[];
  activityTotal: number;
  activitySub: string;
  /** undefined = sin ≥14 días reales → la píldora SE OMITE. */
  activityDelta: number | undefined;
  activitySeries: number[];
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:grid-rows-2">
      {/* 1. Gasto en IA — héroe. Suscripción fija: NUNCA lleva delta. */}
      <TileShell
        onClick={onToggleSpend}
        active={spendOpen}
        accent="var(--gold)"
        className="sm:col-span-2 lg:col-span-2 lg:row-span-2"
        hoverLabel={spendOpen ? "cerrar" : "detalles"}
      >
        <TileEyebrow icon={Zap}>Gasto en IA</TileEyebrow>
        <div className="mt-3 font-display text-4xl leading-[1.05] font-bold text-gold md:text-5xl">
          <AnimatedNumber
            value={Math.round(spendValue)}
            format={(n) => `$${Math.round(n).toLocaleString("es")}`}
          />
        </div>
        <div className="mt-1.5 font-mono text-[10.5px] tracking-wider text-muted-foreground">
          {spendSub} · ver desglose
        </div>
        <div aria-hidden className="relative mt-auto h-24 pt-4 opacity-90">
          <Spark series={costSeries} id="spark-cost" color={J.gold} />
        </div>
      </TileShell>

      {/* 2. Tiempo ahorrado — $0 literal hasta calibrar; la calibración vive en /skills. */}
      <TileShell to="/skills" accent="var(--ok)" className="lg:col-span-2" hoverLabel="calibrar →">
        <TileEyebrow icon={DollarSign}>Tiempo ahorrado</TileEyebrow>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div
              className="mt-3 font-display text-3xl leading-[1.05] font-bold"
              style={{ color: "var(--ok)" }}
            >
              {savedConfigured ? (
                <AnimatedNumber
                  value={savedDollars}
                  format={(n) => `$${Math.round(n).toLocaleString("es")}`}
                />
              ) : (
                "$0"
              )}
            </div>
            <div className="mt-1.5 font-mono text-[10.5px] tracking-wider text-muted-foreground">
              {savedConfigured
                ? `${savedMinutesLabel} ahorradas · ${configuredCount} skill${configuredCount === 1 ? "" : "s"} configurada${configuredCount === 1 ? "" : "s"}`
                : `${skillsDetected} skill${skillsDetected === 1 ? "" : "s"} detectada${skillsDetected === 1 ? "" : "s"} · configurar`}
            </div>
          </div>
          <div aria-hidden className="h-14 w-32 shrink-0 opacity-90">
            <Spark series={savedSeries} id="spark-saved" color={J.green} cumulative />
          </div>
        </div>
      </TileShell>

      {/* 3. Actividad — no clickeable; delta con gates exactos o se omite. */}
      <TileShell accent="var(--hud-violet)" className="lg:col-span-2">
        <TileEyebrow icon={TrendingUp}>Actividad</TileEyebrow>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="mt-3 flex flex-wrap items-baseline gap-2">
              <span className="font-display text-3xl leading-[1.05] font-bold text-foreground">
                <AnimatedNumber value={activityTotal} />
              </span>
              {activityDelta != null && <DeltaPill delta={activityDelta} />}
            </div>
            <div className="mt-1.5 font-mono text-[10.5px] tracking-wider text-muted-foreground">
              {activitySub}
            </div>
          </div>
          <div aria-hidden className="h-14 w-32 shrink-0 opacity-90">
            <Spark series={activitySeries} id="spark-act" color={J.violet} />
          </div>
        </div>
      </TileShell>
    </div>
  );
}
