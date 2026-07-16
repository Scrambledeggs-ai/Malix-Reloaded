/*
 * Skills recomendadas — sección 26 del home v1, mudada a /skills.
 * Data: ld.skills.recommended[] (evidence-driven, del aggregator).
 * Contratos: sección OCULTA si el array está vacío (el caller gatea por
 * length > 0); todos los números salen de campos reales del recommender.
 * Los strings EN de v1 ("Recommended skill", "confidence", "saved",
 * "signals") eran una violación preexistente — acá van en tuteo.
 */
import { useState } from "react";
import { Lightbulb, TrendingUp } from "lucide-react";

export interface SkillRecommendation {
  name: string;
  command: string;
  evidenceCount: number;
  basis: string;
  predictedSavings: { hoursPerMonth: number; dollarsPerMonth: number };
  confidence: number;
  inspiredBy: string[];
}

function RecomendadaCard({ rec }: { rec: SkillRecommendation }) {
  const conf = Math.round(rec.confidence * 100);
  const [copied, setCopied] = useState(false);
  const onCopy = () => {
    try {
      navigator.clipboard?.writeText(rec.command);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {}
  };
  return (
    <div
      className="group relative overflow-hidden rounded-[10px] border p-4 transition-colors hover:border-gold"
      style={{
        borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
        background: "var(--hud-panel)",
      }}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ background: "var(--hud-violet)" }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-12 -right-12 h-32 w-32 rounded-full opacity-25 blur-3xl transition-opacity group-hover:opacity-50"
        style={{ background: "var(--hud-violet)" }}
      />
      <div className="relative">
        <div className="mb-3 flex items-center justify-between">
          <div
            className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em]"
            style={{ color: "var(--hud-violet)" }}
          >
            <Lightbulb className="h-3 w-3" />
            Skill recomendada
          </div>
          <div className="font-mono text-[10px] tabular-nums text-muted-foreground">
            {conf}% confianza
          </div>
        </div>
        <div className="mb-1.5 font-mono text-base font-semibold text-foreground">{rec.name}</div>
        <p className="mb-3 text-[12px] leading-relaxed text-muted-foreground">{rec.basis}</p>

        <div className="mb-3 flex items-center gap-3 font-mono text-[11px] tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-ok">
            <TrendingUp className="h-3 w-3" />${rec.predictedSavings.dollarsPerMonth}/mes
          </span>
          <span className="text-muted-foreground/60">·</span>
          <span className="text-muted-foreground">
            {rec.predictedSavings.hoursPerMonth}h ahorradas
          </span>
          <span className="text-muted-foreground/60">·</span>
          <span className="text-muted-foreground">{rec.evidenceCount} señales</span>
        </div>

        <div
          className="mb-3 flex items-center gap-2 rounded-md border px-2.5 py-2"
          style={{ background: "rgba(0,0,0,0.4)", borderColor: "var(--line)" }}
        >
          <code className="flex-1 truncate font-mono text-[11px] text-gold-hi">{rec.command}</code>
          <button
            onClick={onCopy}
            className="shrink-0 rounded border px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:border-gold hover:text-foreground"
            style={{ borderColor: "var(--line)" }}
            title="Copiar"
          >
            {copied ? "¡Copiado!" : "Copiar"}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {rec.inspiredBy.map((s, i) => (
            <span
              key={i}
              className="rounded px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground/70"
              style={{ background: "rgba(240,236,224,0.04)" }}
            >
              {s}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SkillsRecomendadas({ recs }: { recs: SkillRecommendation[] }) {
  // "actualizado esta mañana" de v1 se omite: era una afirmación de frescura
  // que no sale de ningún campo real. Las señales sí (evidenceCount).
  const señales = recs.reduce((a, s) => a + s.evidenceCount, 0);
  return (
    <section>
      <div className="section-band">
        <div className="eyebrow">// sugerencias</div>
      </div>
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-[15px] font-bold uppercase tracking-[0.12em] text-foreground">
          Skills que tus sesiones están pidiendo
        </h2>
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          Basado en {señales} señales
        </span>
      </div>
      <p className="mb-4 max-w-2xl text-[12px] text-muted-foreground">
        Motor detectó patrones que se repiten en tus sesiones. Son candidatas perfectas para
        convertir en skill y dejar de hacerlas a mano.
      </p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {recs.map((r) => (
          <RecomendadaCard key={r.name} rec={r} />
        ))}
      </div>
    </section>
  );
}
