/*
 * Capa Costo (/costo) — "$ inteligencia de costo" del rediseño JARVIS v2.
 * Concentra las secciones 9, 10, 11, 13 y 15 del home v1 (mapa-index-home):
 * toggle de período, KPI bento de gasto/ahorro/actividad, desglose de gasto,
 * tira Suscripciones/Tokens con tokenomics, y el UsagePanel de ventanas.
 *
 * v2: cero globals de módulo — todo deriva de useLiveData() en render y
 * baja por props (React Query dedupea el fetch entre componentes).
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ContentPage } from "@/components/jarvis/stage";
import { DHead, DSub } from "@/components/jarvis/hud";
import { useLiveData } from "@/lib/use-live-data";
import { useTimeSaved, formatHours, type Period } from "@/lib/time-saved";
import { usePriceOverrides } from "@/hooks/use-price-overrides";
import { claudeDetectedMonthly, usePlanOverride } from "@/lib/plan-override";
import { computeUsageDaily, dataFlags, messages7d } from "@/components/costo/cost-data";
import { SpendKpis } from "@/components/costo/spend-kpis";
import { SpendExpansion } from "@/components/costo/spend-expansion";
import { SpendStrip } from "@/components/costo/spend-strip";
import { CostSidePanel } from "@/components/costo/cost-side-panel";
import { UsagePanel } from "@/components/usage-panel";
import { BudgetAlert, CostProjection, ModelComparator } from "@/components/malix-features";

export const Route = createFileRoute("/costo")({
  head: () => ({
    meta: [
      { title: "Costo — Motor Agéntico" },
      {
        name: "description",
        content:
          "Inteligencia de costo: gasto en IA, ROI de suscripciones, equivalente API por modelo y ventanas de uso del plan.",
      },
    ],
  }),
  component: CostoPage,
});

function CostoPage() {
  const ld = useLiveData();
  const { hasRealActivity } = dataFlags(ld);
  const usageDaily = computeUsageDaily(ld);
  const { rate, minutesFor } = useTimeSaved();
  const { getPrice } = usePriceOverrides();
  const { override: planOverride } = usePlanOverride();

  // Sección 9 — toggle de período. Controla los KPIs de GASTO (spendPeriod);
  // no existe acá el `period` de las skill cards de v1 (congelado en /skills).
  const [spendPeriod, setSpendPeriod] = useState<Period>("month");
  const [spendOpen, setSpendOpen] = useState(false);

  // Costo de tokens (equivalente API) sumado del daily[] REAL, por ventana —
  // el fix v1 contra el "$102 falso" inflado ×4 se preserva tal cual:
  // ventanas reales slice(-7) / slice(-28), nunca multiplicadores sintéticos.
  const weekSpend = usageDaily.slice(-7).reduce((a, d) => a + d.cost, 0);
  const monthSpend = usageDaily.slice(-28).reduce((a, d) => a + d.cost, 0);
  const tokenEquivalent =
    spendPeriod === "day"
      ? (usageDaily[usageDaily.length - 1]?.cost ?? 0)
      : spendPeriod === "week"
        ? weekSpend
        : monthSpend;
  const spendSub =
    spendPeriod === "day" ? "hoy" : spendPeriod === "week" ? "últimos 7 días" : "últimos 28 días";
  const spendFactor = spendPeriod === "day" ? 1 / 7 : spendPeriod === "week" ? 1 : 4;

  // Gasto plano real: suma de suscripciones DETECTADAS (OpenRouter queda
  // fuera — es pay-as-you-go, no cuota fija). Escalado al período elegido.
  // Denominador IDÉNTICO al de /share y al SpendStrip de esta misma página:
  // respeta los price-overrides con los MISMOS slugs (Claude "anthropic",
  // ChatGPT+Codex "openai") — si no, EditablePrice actualiza la tira pero
  // el KPI héroe queda con el precio viejo: dos números contradictorios.
  const ldSubs = ld?.subscriptions ?? {};
  const claudeSub = ldSubs?.claude;
  const claudeDetected =
    !!claudeSub &&
    (Number(claudeSub?.credCount ?? 0) > 0 || claudeSub?.authMode === "oauth" || claudeSub?.plan);
  const chatgptPresent = ldSubs?.chatgpt?.hasOauth || ldSubs?.chatgpt?.present;
  const codexSub = ldSubs?.codex;
  const flatMonthlySpend =
    (claudeDetected
      ? (getPrice("anthropic", claudeDetectedMonthly(claudeSub, planOverride)) ?? 0)
      : 0) +
    (chatgptPresent
      ? (getPrice(
          "openai",
          Number.isFinite(ldSubs?.chatgpt?.monthlyPrice) ? ldSubs.chatgpt.monthlyPrice : null,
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
    // Gemini y Perplexity: sin precio detectable — entran solo cuando el
    // usuario define el suyo con el lápiz (mismo slug que la tile).
    (ldSubs?.gemini?.present ? (getPrice("googlegemini", null) ?? 0) : 0) +
    (ldSubs?.perplexity?.present ? (getPrice("perplexity", null) ?? 0) : 0);
  const spendValue =
    spendPeriod === "day"
      ? flatMonthlySpend / 30
      : spendPeriod === "week"
        ? (flatMonthlySpend / 30) * 7
        : flatMonthlySpend;

  // Tendencia REAL de actividad: últimos 7 días vs los 7 previos del daily[].
  // Exige ≥14 días de data real y semana previa > 0; si no, undefined y la
  // píldora SE OMITE (nunca un % inventado). El gasto jamás lleva delta.
  const realDaily: any[] = Array.isArray(ld?.daily) ? ld.daily : [];
  const activityDelta: number | undefined = (() => {
    if (!hasRealActivity || realDaily.length < 14) return undefined;
    const sum = (arr: any[]) => arr.reduce((a, d) => a + (Number(d?.messages) || 0), 0);
    const recent = sum(realDaily.slice(-7));
    const prev = sum(realDaily.slice(-14, -7));
    if (prev <= 0) return undefined;
    return ((recent - prev) / prev) * 100;
  })();

  // Ahorro por skills: SIEMPRE la calibración real del usuario (minutesFor,
  // localStorage .time-saved.v1) × su tarifa. Sin calibración → $0 literal.
  const liveSkills: { name: string; uses7d: number }[] = Array.isArray(ld?.skills?.active)
    ? ld.skills.active.map((s: any) => ({
        name: String(s?.name || "/skill"),
        uses7d: Number(s?.uses7d) || 0,
      }))
    : [];
  const saved28 = liveSkills.reduce(
    (a, s) => {
      const mins = s.uses7d * 4 * minutesFor(s.name);
      return { minutes: a.minutes + mins, dollars: a.dollars + (mins / 60) * rate };
    },
    { minutes: 0, dollars: 0 },
  );
  const savedPeriod = {
    minutes: saved28.minutes * (spendFactor / 4),
    dollars: saved28.dollars * (spendFactor / 4),
  };
  const configuredCount = liveSkills.filter((s) => minutesFor(s.name) > 0).length;
  const skillsConfigured = configuredCount > 0;

  // Subtítulo del header: plan detectado + margen real de la ventana medida.
  // Sin detección → SIN subtítulo (nada fabricado).
  const cw = ld?.usage?.claudeWindow;
  const plan: string | null = ldSubs?.claude?.plan ?? cw?.plan ?? null;
  const cwWindows: any[] = Array.isArray(cw?.windows) ? cw.windows : [];
  const marginWin = cwWindows.find((w) => /seman/i.test(String(w?.label))) ?? cwWindows[0] ?? null;
  const headerSub = plan
    ? marginWin && Number.isFinite(Number(marginWin.pct))
      ? `${plan} · margen ${Math.max(0, 100 - Math.round(Number(marginWin.pct)))}% (${String(marginWin.label).toLowerCase()})`
      : `${plan} detectado`
    : null;

  return (
    <ContentPage wide>
      {/* Header de capa + toggle de período (sección 9) */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <DHead icon="$">inteligencia de costo</DHead>
          {headerSub ? <DSub>{headerSub}</DSub> : null}
        </div>
        <div
          className="inline-flex rounded-lg border p-0.5"
          style={{ borderColor: "var(--line)", background: "rgba(0,0,0,0.25)" }}
        >
          {(["day", "week", "month"] as Period[]).map((p) => (
            <button
              key={p}
              onClick={() => setSpendPeriod(p)}
              className={`rounded-md px-3.5 py-1.5 font-mono text-[10px] tracking-[0.18em] uppercase transition-all ${
                spendPeriod === p
                  ? "bg-gold font-semibold text-black shadow-sm"
                  : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
              }`}
            >
              {p === "day" ? "Hoy" : p === "week" ? "7 días" : "28 días"}
            </button>
          ))}
        </div>
      </div>

      {/* Malix: presupuesto mensual + proyección de gasto */}
      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <BudgetAlert liveData={ld} />
        <CostProjection liveData={ld} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-4">
          {/* Sección 10 — KPI bento */}
          <SpendKpis
            spendValue={spendValue}
            spendSub={spendSub}
            spendOpen={spendOpen}
            onToggleSpend={() => setSpendOpen((v) => !v)}
            costSeries={hasRealActivity ? usageDaily.map((d) => d.cost) : []}
            savedConfigured={skillsConfigured}
            savedDollars={Math.round(savedPeriod.dollars)}
            savedMinutesLabel={formatHours(savedPeriod.minutes)}
            configuredCount={configuredCount}
            skillsDetected={liveSkills.length}
            savedSeries={skillsConfigured && hasRealActivity ? usageDaily.map((d) => d.runs) : []}
            activityTotal={Number(ld?.summary?.totalAssistantMessages ?? 0)}
            activitySub={`${messages7d(ld).toLocaleString("es")} turnos últimos 7d · ${Number(ld?.summary?.projectsTracked ?? 0)} proyectos`}
            activityDelta={activityDelta}
            activitySeries={hasRealActivity ? usageDaily.map((d) => d.messages) : []}
          />

          {/* Sección 11 — desglose de gasto (abre desde el KPI héroe) */}
          {spendOpen && (
            <SpendExpansion
              ld={ld}
              onClose={() => setSpendOpen(false)}
              spendValue={spendValue}
              tokenEquivalent={tokenEquivalent}
              spendSub={spendSub}
            />
          )}

          {/* Sección 13 — tira Suscripciones / Tokens + tokenomics */}
          <SpendStrip
            ld={ld}
            tokenEquivalent={tokenEquivalent}
            spendSub={spendSub}
            monthSpend={monthSpend}
          />

          {/* Sección 15 — uso en vivo (ventanas 5h/semanal + refresh) */}
          <UsagePanel />

          {/* Malix: comparador de modelos */}
          <ModelComparator liveData={ld} />
        </div>

        {/* Panel lateral — ventanas del plan + $ por modelo (look prototipo) */}
        <CostSidePanel ld={ld} tokenEquivalent={tokenEquivalent} spendSub={spendSub} />
      </div>
    </ContentPage>
  );
}
