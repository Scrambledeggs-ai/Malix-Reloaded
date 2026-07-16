/*
 * Calibración de ROI — sección 12 del home v1 (SkillsSavedExpansion),
 * mudada a /skills como sección fija (el "cerrar" del acordeón ya no aplica).
 *
 * ESTE PANEL ES EL MECANISMO DE CALIBRACIÓN del que dependen el KPI héroe
 * de /costo, el orbital de Vista y las SkillCards. No cambiar la semántica:
 *   - Escrituras a motor-agentico.hourly-rate.v1 y .time-saved.v1 vía
 *     useTimeSaved (setRate / setMinutesFor) — keys INTOCABLES.
 *   - Todo en $0 hasta que el usuario calibre (cero estimaciones inventadas).
 *   - dollars = (min × usos-del-período / 60) × rate por fila.
 *   - Toggle min↔hr por fila: estado local, hr persiste ×60 redondeado.
 */
import { useState } from "react";
import { DollarSign, Terminal as TerminalIcon, Sparkles } from "lucide-react";
import { runsIn, type Period } from "@/lib/time-saved";
import { HudTag } from "@/components/jarvis/hud";
import { periodWordEs, type TopSkill } from "./skills-lib";

// String EN dentro del prompt = permitido (lo lee el LLM, no el usuario).
const ASK_AI_COMMAND = `claude "Mira mis skills en ~/.claude/ y estima cuántos minutos ahorra cada una por uso comparado con hacerlo a mano. Devuelve JSON tipo {\\"skillName\\": minutos}. Sé conservador — solo cuenta el tiempo que la skill realmente ahorra."`;

export function CalibracionRoi({
  skills,
  rate,
  setRate,
  minutesFor,
  setMinutesFor,
  period,
}: {
  skills: TopSkill[];
  rate: number;
  setRate: (n: number) => void;
  minutesFor: (name: string) => number;
  setMinutesFor: (name: string, value: number) => void;
  period: Period;
}) {
  const sorted = [...skills].sort((a, b) => b.uses * b.minsPerRun - a.uses * a.minsPerRun);
  const configuredCount = skills.filter((s) => minutesFor(s.name) > 0).length;
  const [showAskAi, setShowAskAi] = useState(false);
  const [copied, setCopied] = useState(false);
  // Toggle de unidad por fila: "min" o "hr" (solo display; persiste minutos)
  const [units, setUnits] = useState<Record<string, "min" | "hr">>({});
  const getUnit = (name: string) => units[name] ?? "min";

  return (
    <div
      id="calibracion-roi"
      className="j-card-corner relative overflow-hidden rounded-[10px] border backdrop-blur-[3px]"
      style={{
        borderColor: "color-mix(in oklab, var(--ok) 30%, transparent)",
        background:
          "radial-gradient(120% 80% at 0% 0%, color-mix(in oklab, var(--ok) 8%, transparent), transparent 60%), var(--hud-panel)",
      }}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ background: "var(--ok)" }}
      />

      <div
        className="flex items-center justify-between border-b px-5 py-3"
        style={{ borderColor: "var(--line)" }}
      >
        <div className="flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-ok" />
          <div className="font-display text-[12px] font-bold uppercase tracking-[0.15em] text-foreground">
            Calibración de ROI
          </div>
          <HudTag>ajusta tus estimaciones</HudTag>
        </div>
        <button
          onClick={() => setShowAskAi((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors hover:border-gold"
          style={{
            borderColor: "color-mix(in oklab, var(--hud-violet) 40%, transparent)",
            background: "color-mix(in oklab, var(--hud-violet) 10%, transparent)",
            color: "var(--hud-violet)",
          }}
        >
          <TerminalIcon className="h-3 w-3" /> Pregunta a IA
        </button>
      </div>

      {/* Panel de comando "Pregunta a IA" — copiable */}
      {showAskAi && (
        <div
          className="border-b px-5 py-4"
          style={{
            borderColor: "var(--line)",
            background: "color-mix(in oklab, var(--hud-violet) 4%, transparent)",
          }}
        >
          <div className="flex items-start gap-3">
            <div
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
              style={{
                borderColor: "color-mix(in oklab, var(--hud-violet) 30%, transparent)",
                background: "color-mix(in oklab, var(--hud-violet) 12%, transparent)",
              }}
            >
              <TerminalIcon className="h-3.5 w-3.5" style={{ color: "var(--hud-violet)" }} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-1 text-[11px] font-semibold text-foreground">
                Que Claude estime tu ahorro de tiempo
              </div>
              <div className="mb-3 font-mono text-[10px] text-muted-foreground">
                Pega este comando en tu terminal. Claude escanea tus skills y estima cuántos minutos
                ahorra cada una por uso. Después ingresa los números abajo.
              </div>
              <div className="group relative">
                <pre
                  className="overflow-x-auto rounded-md border p-3 font-mono text-[10.5px] leading-relaxed break-all whitespace-pre-wrap text-gold-hi"
                  style={{ background: "rgba(0,0,0,0.4)", borderColor: "var(--line)" }}
                >
                  {ASK_AI_COMMAND}
                </pre>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(ASK_AI_COMMAND).then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1400);
                    });
                  }}
                  className="absolute top-2 right-2 rounded border px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-muted-foreground transition-colors hover:border-gold hover:text-foreground"
                  style={{ borderColor: "var(--line)", background: "rgba(5,5,5,0.8)" }}
                >
                  {copied ? "¡Copiado!" : "Copiar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tarifa por hora — persiste a motor-agentico.hourly-rate.v1 */}
      <div
        className="flex flex-wrap items-center gap-4 border-b px-5 py-4"
        style={{ borderColor: "var(--line)" }}
      >
        <div className="min-w-[260px] flex-1">
          <div className="mb-0.5 text-[11px] font-semibold text-foreground">Tu tarifa por hora</div>
          <div className="font-mono text-[10px] text-muted-foreground">
            Cuánto vale una hora de tu tiempo. Convierte minutos ahorrados a dinero en cada skill.
          </div>
        </div>
        <div
          className="flex items-center gap-2 rounded-md border px-3 py-2"
          style={{ borderColor: "var(--line)", background: "rgba(0,0,0,0.3)" }}
        >
          <span className="font-mono text-[11px] text-muted-foreground">$</span>
          <input
            type="number"
            min={0}
            value={rate}
            onChange={(e) => setRate(Number(e.target.value) || 0)}
            className="w-20 bg-transparent font-display text-[14px] font-bold tabular-nums outline-none"
            aria-label="Tarifa por hora"
          />
          <span className="font-mono text-[10px] text-muted-foreground">/ hora</span>
        </div>
      </div>

      {/* Empty state honesto: 0 configuradas = todo en $0 hasta calibrar */}
      {configuredCount === 0 && skills.length > 0 && (
        <div className="border-b px-5 py-6" style={{ borderColor: "var(--line)" }}>
          <div
            className="rounded-[10px] border border-dashed p-5 text-center"
            style={{
              borderColor: "color-mix(in oklab, var(--ok) 25%, transparent)",
              background: "color-mix(in oklab, var(--ok) 3%, transparent)",
            }}
          >
            <div className="mb-2 text-[28px]">🎯</div>
            <div className="mb-1 text-[13px] font-semibold text-foreground">
              Aún no configuras tus estimaciones
            </div>
            <div className="mx-auto mb-3 max-w-sm text-[11px] text-muted-foreground">
              Define cuántos minutos te ahorra cada skill por uso para empezar a medir tu ROI. Usa
              el botón <strong style={{ color: "var(--hud-violet)" }}>Pregunta a IA</strong> de
              arriba para estimaciones automáticas, o ingrésalos manualmente abajo.
            </div>
            <div className="font-mono text-[10px] text-muted-foreground">
              {skills.length} skill{skills.length !== 1 ? "s" : ""} detectada
              {skills.length !== 1 ? "s" : ""} · todas en $0 hasta configurarlas
            </div>
          </div>
        </div>
      )}

      {/* Tabla de skills — scrolleable */}
      <div className="j-scroll max-h-[320px] overflow-y-auto">
        <table className="w-full text-[12px]">
          <thead
            className="sticky top-0 font-mono text-[10px] uppercase tracking-wider text-muted-foreground backdrop-blur"
            style={{ background: "rgba(10,10,10,0.85)" }}
          >
            <tr>
              <th className="px-4 py-2 text-left font-medium">Skill</th>
              <th className="px-4 py-2 text-right font-medium">Usos · {periodWordEs(period)}</th>
              <th className="px-4 py-2 text-left font-medium">Tiempo ahorrado por uso</th>
              <th className="px-4 py-2 text-right font-medium">$ ahorrado</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((s) => {
              const min = minutesFor(s.name) || s.minsPerRun;
              const uses = runsIn(s.uses, period);
              const dollars = ((min * uses) / 60) * rate;
              const unit = getUnit(s.name);
              const displayValue = unit === "hr" ? +(min / 60).toFixed(2) : min;
              const Icon = s.icon;
              return (
                <tr
                  key={s.name}
                  className="border-t transition-colors hover:bg-white/[0.03]"
                  style={{ borderColor: "var(--line)" }}
                >
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-2">
                      <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="truncate font-mono font-medium text-foreground">
                        {s.name}
                      </span>
                      {s.estimateSource === "ai" && (
                        <span
                          title="Estimado por IA"
                          className="inline-flex items-center gap-0.5 font-mono text-[9px] uppercase tracking-wider"
                          style={{ color: "var(--hud-violet)" }}
                        >
                          <Sparkles className="h-2.5 w-2.5" /> ai
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums text-muted-foreground">
                    {Math.round(uses)}
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        step={unit === "hr" ? 0.25 : 1}
                        value={displayValue}
                        onChange={(e) => {
                          const v = Number(e.target.value) || 0;
                          // hr persiste ×60 redondeado — la key guarda minutos
                          setMinutesFor(s.name, unit === "hr" ? Math.round(v * 60) : v);
                        }}
                        className="w-16 rounded border px-2 py-1 text-right font-mono text-[11px] tabular-nums outline-none focus:border-gold"
                        style={{ borderColor: "var(--line)", background: "rgba(0,0,0,0.3)" }}
                        aria-label={`${s.name} minutos ahorrados por uso`}
                      />
                      <button
                        onClick={() =>
                          setUnits((u) => ({ ...u, [s.name]: unit === "min" ? "hr" : "min" }))
                        }
                        className="w-8 rounded border px-1.5 py-1 text-center font-mono text-[9px] uppercase tracking-wider text-muted-foreground transition-colors hover:border-gold hover:text-foreground"
                        style={{ borderColor: "var(--line)" }}
                        title="Cambia entre minutos y horas"
                      >
                        {unit}
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-2 text-right font-display font-bold tabular-nums text-ok">
                    ${Math.round(dollars).toLocaleString("es")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
