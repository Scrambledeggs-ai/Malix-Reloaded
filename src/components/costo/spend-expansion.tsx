/*
 * SpendExpansion — desglose del KPI "Gasto en IA" (sección 11 del contrato).
 * 3 tabs: Suscripciones (detectadas reales) / Variable (pay-as-you-go) /
 * Cómo ahorrar (tips genéricos SIN montos inventados — las recomendaciones
 * reales per-skill vienen del Dream).
 *
 * Mejora consciente sobre v1 (documentada en el mapa): el useMemo de
 * buildSubscriptionRows ahora depende de `ld` — si llega data nueva con el
 * panel abierto, las filas se actualizan (en v1 quedaban congeladas al montar).
 */
import { useMemo, useState } from "react";
import { Lightbulb, Sparkles, TrendingUp, Zap } from "lucide-react";
import { usePriceOverrides } from "@/hooks/use-price-overrides";
import { PLAN_TIERS, usePlanOverride } from "@/lib/plan-override";
import { buildSubscriptionRows } from "./cost-data";

/* Tips genéricos de ahorro — a propósito SIN montos: son verdad para
   cualquier operador sin importar su model split. */
const SAVINGS_TIPS = [
  {
    icon: Sparkles,
    title: "Manda los reads simples a Haiku",
    saving: "Dólares / mes",
    detail:
      "Cuando la mayoría de tus llamadas a Opus son sub-4k tokens, cambiar las skills de lectura a Haiku suma rápido.",
  },
  {
    icon: Zap,
    title: "Activa prompt caching para contexto repetido",
    saving: "Dólares / mes",
    detail:
      "Skills que envían el mismo system prompt cada vez cachean limpio — los input tokens caen ~40%.",
  },
  {
    icon: TrendingUp,
    title: "Bundle workflows repetitivos en una sola skill",
    saving: "Horas / semana",
    detail:
      "Reduce overhead de contexto al reusar una sola sesión. La Revisión del Sueño te muestra los candidatos específicos de tu uso.",
  },
] as const;

function MiniTotal({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div className="text-right">
      <div className="font-mono text-[9px] tracking-[0.18em] text-muted-foreground uppercase">
        {label}
      </div>
      <div className="font-display text-[14px] font-bold tabular-nums" style={{ color: accent }}>
        {value}
      </div>
    </div>
  );
}

export function SpendExpansion({
  ld,
  onClose,
  spendValue,
  tokenEquivalent,
  spendSub,
}: {
  ld: any;
  onClose: () => void;
  spendValue: number;
  tokenEquivalent: number;
  spendSub: string;
}) {
  const [tab, setTab] = useState<"subs" | "variable" | "save">("subs");
  // Precios EFECTIVOS (override del usuario > detectado) — mismo denominador
  // que el KPI héroe: las filas y los MiniTotals no pueden mostrar el precio
  // crudo del aggregator o el desglose contradice al héroe y la resta
  // fabrica gasto variable inexistente.
  const { getPrice } = usePriceOverrides();
  // Plan de Claude corregible (Ajustes): renombra la fila y su precio default
  // pasa a ser el de lista del plan elegido; el override de PRECIO del lápiz
  // sigue mandando (cascada: lápiz > plan elegido > detectado).
  const { override } = usePlanOverride();
  const subscriptions = useMemo(() => {
    const rows = buildSubscriptionRows(ld, getPrice);
    if (!override) return rows;
    return rows.map((r) => {
      if (r.slug !== "anthropic") return r;
      const monthly = getPrice("anthropic", PLAN_TIERS[override].listPrice);
      return {
        ...r,
        name: override,
        monthly,
        plan: monthly !== null ? `$${monthly} / mes` : "Suscripción",
      };
    });
  }, [ld, getPrice, override]);

  const subsFixed = subscriptions.reduce((sum, s) => sum + (s.monthly ?? 0), 0);
  const variableTotal = Math.max(0, spendValue - subsFixed);

  // Variable = pay-per-use REAL. Solo OpenRouter detectado (misma condición
  // que detectSubscriptions); sin detección → empty-state honesto y chip en 0.
  const openrouterDetected = !!ld?.subscriptions?.openrouter?.label;

  const tabs = [
    { id: "subs", label: "Suscripciones", count: subscriptions.length, accent: "var(--gold)" },
    {
      id: "variable",
      label: "Variable",
      count: openrouterDetected ? 1 : 0,
      accent: "var(--hud-violet)",
    },
    { id: "save", label: "Cómo ahorrar", count: SAVINGS_TIPS.length, accent: "var(--ok)" },
  ] as const;

  return (
    <div
      className="overflow-hidden rounded-[10px] border backdrop-blur-[3px]"
      style={{
        borderColor: "color-mix(in oklab, var(--gold) 30%, transparent)",
        background:
          "radial-gradient(140% 100% at 0% 0%, rgba(42,26,5,0.85) 0%, rgba(18,10,2,0.85) 50%, rgba(10,5,0,0.85) 100%)",
        boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.04), 0 16px 48px -16px rgba(245,179,1,0.35)",
      }}
    >
      {/* Header — totales de un vistazo */}
      <div
        className="flex flex-wrap items-center gap-5 border-b px-5 py-4"
        style={{ borderColor: "var(--line)" }}
      >
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-gold" />
          <div className="font-display text-[12px] font-bold tracking-wider uppercase">
            Gasto en IA
          </div>
          <span className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
            {spendSub}
          </span>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-5">
          <MiniTotal
            label="Suscripciones"
            value={`$${subsFixed.toLocaleString("es")}`}
            accent="var(--gold)"
          />
          <span className="text-white/15">·</span>
          <MiniTotal
            label="Equivalente API"
            value={`$${Math.round(tokenEquivalent).toLocaleString("es")}`}
            accent="var(--hud-violet)"
          />
          <span className="text-white/15">·</span>
          <MiniTotal
            label="Pagas"
            value={`$${Math.round(spendValue).toLocaleString("es")}`}
            accent="var(--foreground)"
          />
          <button
            onClick={onClose}
            className="ml-2 font-mono text-[10px] tracking-wider text-muted-foreground uppercase hover:text-foreground"
          >
            cerrar
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 font-mono text-[10px] tracking-[0.18em] uppercase transition-colors"
              style={{
                borderColor: active
                  ? `color-mix(in oklab, ${t.accent} 40%, transparent)`
                  : "rgba(255,255,255,0.08)",
                background: active
                  ? `color-mix(in oklab, ${t.accent} 10%, transparent)`
                  : "transparent",
                color: active ? t.accent : "var(--muted-foreground)",
              }}
            >
              {t.label}
              <span className="text-[10px] tabular-nums opacity-70">{t.count}</span>
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="min-h-[230px] p-5">
        {tab === "subs" && subscriptions.length === 0 && (
          <div className="rounded-[10px] border border-dashed border-white/10 p-6 text-center text-[12px] text-muted-foreground">
            No se detectaron suscripciones de IA en esta máquina. El aggregator busca Claude OAuth,
            Codex OAuth, y OpenRouter — re-ejecuta{" "}
            <code className="text-foreground/80">bun run scripts/aggregate.ts</code> después de
            iniciar sesión.
          </div>
        )}
        {tab === "subs" && subscriptions.length > 0 && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {subscriptions.map((s) => (
              <div
                key={s.name}
                className="flex items-center gap-3 rounded-[8px] border p-3 transition-colors hover:border-gold"
                style={{ borderColor: "var(--line)", background: "var(--hud-panel)" }}
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px]"
                  style={{
                    background: `#${s.color}1f`,
                    boxShadow: `inset 0 0 0 1px #${s.color}55`,
                  }}
                >
                  <img
                    src={`https://cdn.simpleicons.org/${s.slug}/FFFFFF`}
                    alt=""
                    className="h-4 w-4"
                    loading="lazy"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = "none";
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="truncate text-[12.5px] font-semibold">{s.name}</div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-gold">
                      {s.plan}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[10.5px] text-muted-foreground">
                    {s.usage}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "variable" && !openrouterDetected && (
          <div className="rounded-[10px] border border-dashed border-white/10 p-6 text-center text-[12px] text-muted-foreground">
            Sin gasto variable detectado — OpenRouter u otros pay-per-use aparecerán aquí al
            detectarse.
          </div>
        )}
        {tab === "variable" && openrouterDetected && (
          <div
            className="rounded-[10px] border p-5"
            style={{ borderColor: "var(--line)", background: "rgba(0,0,0,0.3)" }}
          >
            <div className="mb-1 flex items-baseline justify-between">
              <div
                className="font-mono text-[10px] tracking-[0.2em] uppercase"
                style={{ color: "color-mix(in oklab, var(--hud-violet) 75%, white)" }}
              >
                OpenRouter · uso por demanda
              </div>
              <div
                className="font-display text-2xl font-bold tabular-nums"
                style={{ color: "var(--hud-violet)" }}
              >
                ${variableTotal.toFixed(2)}
              </div>
            </div>
            <div className="mb-4 text-[11px] text-muted-foreground">
              Llamadas API por uso fuera de cualquier suscripción. Bueno para fallback y DeepSeek.
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, (variableTotal / Math.max(spendValue, 1)) * 100)}%`,
                  background:
                    "linear-gradient(90deg, var(--hud-violet), color-mix(in oklab, var(--hud-violet) 60%, white))",
                }}
              />
            </div>
            <div className="mt-2 font-mono text-[10px] tabular-nums text-muted-foreground">
              {Math.round((variableTotal / Math.max(spendValue, 1)) * 100)}% del gasto total
            </div>
          </div>
        )}

        {tab === "save" && (
          <div className="space-y-2">
            <div className="mb-1 flex items-center justify-between">
              <div
                className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.2em] uppercase"
                style={{ color: "var(--ok)" }}
              >
                <Lightbulb className="h-3 w-3" /> Movimientos de mayor impacto
              </div>
            </div>
            {SAVINGS_TIPS.map((t, i) => {
              const I = t.icon;
              return (
                <div
                  key={i}
                  className="rounded-[10px] border p-3 transition-colors"
                  style={{
                    borderColor: "color-mix(in oklab, var(--ok) 15%, transparent)",
                    background: "color-mix(in oklab, var(--ok) 4%, transparent)",
                  }}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px]"
                      style={{
                        background: "color-mix(in oklab, var(--ok) 15%, transparent)",
                        border: "1px solid color-mix(in oklab, var(--ok) 30%, transparent)",
                      }}
                    >
                      <I className="h-3.5 w-3.5" style={{ color: "var(--ok)" }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[12.5px] font-semibold">{t.title}</div>
                        <span
                          className="shrink-0 font-mono text-[10px] tabular-nums"
                          style={{ color: "var(--ok)" }}
                        >
                          {t.saving}
                        </span>
                      </div>
                      <div className="mt-1 text-[10.5px] text-muted-foreground">{t.detail}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
