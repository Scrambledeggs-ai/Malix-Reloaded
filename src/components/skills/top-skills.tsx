/*
 * "Tus skills" — top cards con $ ahorrado real (sección 20 del home v1,
 * mudada a /skills en v2). Contratos que NO se rompen:
 *   - minsPerRun default 0 → "$0 ahorrado" hasta que el usuario calibre.
 *   - effMin = minutesFor(name) || minsPerRun — la calibración REAL de
 *     localStorage manda (mismo fix documentado en el home v1: sin esto el
 *     héroe mostraba $0 mientras la tabla mostraba ahorro real).
 *   - Orden por usos y luego por $ — las islas de $0/sin uso caen al colapso.
 *   - Empty state con comandos concretos (/recall, /wrap-up, aggregate.ts).
 */
import { useState } from "react";
import { Lightbulb, Sparkles, Pencil } from "lucide-react";
import { runsIn, type Period } from "@/lib/time-saved";
import { HudTag } from "@/components/jarvis/hud";
import { agoEs, periodWordEs, type TopSkill } from "./skills-lib";

interface TopSkillStat extends TopSkill {
  periodUses: number;
  mins: number;
  dollars: number;
}

/* Card individual — en v1 era un Link a /skills; ahora que vivimos EN
   /skills, el click lleva al panel de calibración de abajo (mismo destino
   funcional: editar la estimación de minutos). */
function TopSkillCard({ s, period }: { s: TopSkillStat; period: Period }) {
  const Icon = s.icon;
  const dotColor =
    s.status === "active" ? "var(--ok)" : s.status === "dormant" ? "var(--hud-orange)" : "#5a5647";
  const pw = periodWordEs(period);
  // Gradiente header — 3 variantes JARVIS por hash del nombre (uniqueness
  // por skill dentro de la marca dorada, sin rainbow).
  let h = 0;
  for (let i = 0; i < s.name.length; i++) h = (h * 31 + s.name.charCodeAt(i)) >>> 0;
  const variant = h % 3;
  const headerBg =
    variant === 0
      ? "radial-gradient(circle at 20% 20%, rgba(245,179,1,0.40), transparent 55%)," +
        "radial-gradient(circle at 80% 80%, rgba(255,212,0,0.22), transparent 55%)," +
        "linear-gradient(135deg, #161104, #0a0a0a)"
      : variant === 1
        ? "radial-gradient(circle at 20% 20%, rgba(54,217,138,0.28), transparent 55%)," +
          "radial-gradient(circle at 80% 80%, rgba(245,179,1,0.26), transparent 55%)," +
          "linear-gradient(135deg, #07130c, #0a0a0a)"
        : "radial-gradient(circle at 20% 20%, rgba(245,179,1,0.30), transparent 55%)," +
          "radial-gradient(circle at 80% 80%, rgba(107,78,10,0.45), transparent 55%)," +
          "linear-gradient(135deg, #0a0a0a, #161104)";
  return (
    <a
      href="#calibracion-roi"
      className="group relative flex flex-col overflow-hidden rounded-[10px] border transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-gold"
      style={{
        borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
        background: "var(--hud-panel)",
      }}
      title="Editar la estimación de esta skill en Calibración de ROI"
    >
      <div className="relative h-16 overflow-hidden" style={{ background: headerBg }}>
        {/* dot-grid decorativo (textura, no afirma datos) */}
        <div
          aria-hidden
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              "radial-gradient(circle, rgba(245,179,1,0.22) 1.2px, transparent 1.2px)",
            backgroundSize: "10px 10px",
            backgroundPosition: "5px 5px",
          }}
        />
        <div
          aria-hidden
          className="skill-card-sheen pointer-events-none absolute inset-y-0 -left-1/3 w-1/3"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, rgba(255,212,0,0.28) 50%, transparent 100%)",
          }}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-md bg-black/50 backdrop-blur"
            style={{
              border: "1px solid color-mix(in oklab, var(--gold) 35%, transparent)",
              boxShadow: "0 6px 24px rgba(245,179,1,0.20)",
            }}
          >
            <Icon className="h-4.5 w-4.5 text-gold-hi" />
          </div>
        </div>
        <span
          className="absolute top-2 right-2 h-2 w-2 rounded-full"
          style={{ background: dotColor }}
          title={s.status === "active" ? "activa" : s.status === "dormant" ? "dormida" : "muerta"}
        />
      </div>

      <div className="flex flex-col gap-2.5 p-3.5">
        <div className="min-w-0">
          <div className="truncate font-mono text-[13px] font-semibold text-foreground">
            {s.name}
          </div>
          <div className="font-mono text-[10px] text-muted-foreground">
            último uso {agoEs(s.lastUsed)}
          </div>
        </div>

        <div className="flex items-baseline gap-1.5">
          <span className="font-display text-2xl font-bold tabular-nums text-ok">
            ${Math.round(s.dollars).toLocaleString("es")}
          </span>
          <span className="font-mono text-[10px] text-muted-foreground">ahorrado {pw}</span>
        </div>

        <div
          className="grid grid-cols-2 gap-2 border-t pt-2 text-[11px]"
          style={{ borderColor: "var(--line)" }}
        >
          <div>
            <HudTag>Usado</HudTag>
            <div className="font-display text-[13px] font-bold tabular-nums text-foreground">
              {Math.round(s.periodUses)}×{" "}
              <span className="font-sans text-[10px] font-normal text-muted-foreground">{pw}</span>
            </div>
          </div>
          <div>
            <HudTag className="inline-flex items-center gap-1">
              ~por uso{" "}
              {s.estimateSource === "ai" ? (
                <Sparkles className="h-2.5 w-2.5" />
              ) : (
                <Pencil className="h-2.5 w-2.5" />
              )}
            </HudTag>
            <div className="font-display text-[13px] font-bold tabular-nums text-foreground">
              {s.minsPerRun} min
            </div>
          </div>
        </div>
      </div>
    </a>
  );
}

export function TusSkillsSection({
  skills,
  period,
  minutesFor,
  rate,
}: {
  skills: TopSkill[];
  period: Period;
  minutesFor: (name: string) => number;
  rate: number;
}) {
  const [expanded, setExpanded] = useState(false);

  // uses ya es el conteo 7d → runsIn lo proyecta al período elegido.
  // effMin lee la calibración real de localStorage (nunca inventa minutos).
  const stats: TopSkillStat[] = skills.map((s) => {
    const periodUses = runsIn(s.uses, period);
    const effMin = minutesFor(s.name) || s.minsPerRun;
    const mins = periodUses * effMin;
    return { ...s, minsPerRun: effMin, periodUses, mins, dollars: (mins / 60) * rate };
  });

  if (stats.length === 0) {
    return (
      <div
        className="rounded-[10px] border border-dashed p-6 text-center text-[12px] text-muted-foreground"
        style={{ borderColor: "var(--line)" }}
      >
        No se detectaron skills todavía. Ejecuta cualquier{" "}
        <code className="text-gold-hi">/&lt;comando&gt;</code> en Claude Code (ej.{" "}
        <code className="text-gold-hi">/recall</code>,{" "}
        <code className="text-gold-hi">/wrap-up</code>) y re-ejecuta{" "}
        <code className="text-gold-hi">bun run scripts/aggregate.ts</code> para empezar a registrar.
      </div>
    );
  }

  // Orden por actividad (usos) y luego por $ — así las skills vivas quedan
  // arriba y las "islas de $0 / sin uso" caen al colapso.
  const sorted = [...stats].sort((a, b) => b.uses - a.uses || b.dollars - a.dollars);
  const visible = expanded ? sorted : sorted.slice(0, 4);
  const unusedCount = sorted.slice(4).filter((s) => s.uses === 0).length;

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {visible.map((s) => (
          <TopSkillCard key={s.name} s={s} period={period} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
          <Lightbulb className="h-3 w-3" />
          El tiempo por uso es tu estimación. Haz clic en cualquier card para editarla en
          Calibración de ROI, abajo.
        </div>
        {sorted.length > 4 && (
          <button
            onClick={() => setExpanded((v) => !v)}
            className="rounded-md border px-3 py-1.5 font-mono text-[10px] tracking-[0.18em] uppercase text-muted-foreground transition-colors hover:border-gold hover:text-foreground"
            style={{ borderColor: "var(--line)" }}
          >
            {expanded
              ? "Mostrar top 4"
              : unusedCount > 0
                ? `+ ${unusedCount} sin uso · mostrar`
                : `Ver las ${sorted.length}`}
          </button>
        )}
      </div>
    </>
  );
}
