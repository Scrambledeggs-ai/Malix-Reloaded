/*
 * Tira Suscripciones / Tokens (sección 13 del contrato) — capa Costo v2.
 *
 * Tab Suscripciones: "Pagas $X /mes → sacas $Y en tokens" + píldora ROI
 * SOLO si roi > 0, cards por servicio detectado con EditablePrice
 * (overrides en localStorage motor-agentico-price-overrides, key intocable).
 * apiEquivalent = monthSpend (28 días REALES del daily[]).
 *
 * Tab Tokens: tiles por modelo del modelSplit REAL del aggregator +
 * tokenomics expander (SpendPie con hover, BigStats, token flow, tarifas
 * por MTok). Disclaimers de honestidad EXACTOS de v1: no son montos
 * facturados ni llamadas medidas — es el equivalente a tarifas API
 * publicadas. Empty state con instrucción si modelSplit está vacío.
 */
import { useState, type ComponentType } from "react";
import { Activity as ActivityIcon, ArrowUpRight, DollarSign, Lightbulb, Zap } from "lucide-react";
import { usePriceOverrides } from "@/hooks/use-price-overrides";
import { PLAN_TIERS, usePlanOverride } from "@/lib/plan-override";
import { EditablePrice } from "@/components/editable-price";
import { detectSubscriptions, fmtTokens, modelRates } from "./cost-data";
import claudeLogoPng from "@/assets/claude-logo.webp";
import openaiLogoPng from "@/assets/logos/openai.png";
import openrouterLogoPng from "@/assets/logos/openrouter.webp";
import geminiLogoSvg from "@/assets/logos/googlegemini.svg";
import perplexityLogoSvg from "@/assets/logos/perplexity.svg";

/* Montos con centavos en formato es (separador de miles incluido) — mismo
   locale que el resto de la capa Costo. */
const money2 = (n: number) =>
  n.toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* Logos locales primero (cero requests externos donde ya los tenemos);
   CDN simpleicons como fallback y la inicial como último recurso. */
const LOCAL_LOGOS: Record<string, string> = {
  anthropic: claudeLogoPng,
  openai: openaiLogoPng,
  openrouter: openrouterLogoPng,
  googlegemini: geminiLogoSvg,
  perplexity: perplexityLogoSvg,
};

function BrandLogo({
  slug,
  name,
  color,
  size = "h-5 w-5",
}: {
  slug: string;
  name: string;
  color: string;
  size?: string;
}) {
  const local = LOCAL_LOGOS[slug];
  return (
    <>
      <img
        src={local ?? `https://cdn.simpleicons.org/${slug}/FFFFFF`}
        alt={name}
        className={`relative ${size} object-contain`}
        loading="lazy"
        onError={(e) => {
          const el = e.currentTarget as HTMLImageElement;
          el.style.display = "none";
          const fb = el.nextElementSibling as HTMLElement | null;
          if (fb) fb.style.opacity = "1";
        }}
      />
      <span
        aria-hidden
        style={{ color: `#${color}`, opacity: 0 }}
        className="absolute inset-0 flex items-center justify-center font-display text-[12px] font-bold transition-opacity"
      >
        {name.charAt(0)}
      </span>
    </>
  );
}

/* ---------- Tab Suscripciones ---------- */

function SubscriptionStrip({ ld, apiEquivalent }: { ld: any; apiEquivalent: number }) {
  // Plan de Claude corregible (Ajustes): renombra la tile y usa el precio de
  // lista del plan elegido como default detectado. El override de PRECIO del
  // lápiz (usePriceOverrides) sigue mandando por encima de ambos.
  const { override } = usePlanOverride();
  const subs = detectSubscriptions(ld).map((s) =>
    override && s.slug === "anthropic"
      ? { ...s, name: override, detectedMonthly: PLAN_TIERS[override].listPrice }
      : s,
  );
  const { setPrice, getPrice } = usePriceOverrides();

  if (subs.length === 0) {
    return (
      <div
        className="rounded-[10px] border border-dashed p-6 text-center text-[12px] text-muted-foreground"
        style={{ borderColor: "var(--line)" }}
      >
        No se detectaron suscripciones de IA todavía. Corre{" "}
        <code className="text-foreground/80">bun run scripts/aggregate.ts</code> después de iniciar
        sesión en Claude / ChatGPT / OpenRouter.
      </div>
    );
  }

  const flatTotal = subs.reduce((a, s) => a + (getPrice(s.slug, s.detectedMonthly) ?? 0), 0);
  const roi = flatTotal > 0 ? apiEquivalent / flatTotal : 0;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-[12px]">
          <span className="text-muted-foreground">Pagas</span>
          <span className="font-display text-base font-bold tabular-nums text-foreground">
            ${flatTotal.toLocaleString("es")}
          </span>
          <span className="text-muted-foreground/60">/mes → sacas</span>
          <span className="font-display text-base font-bold tabular-nums text-foreground">
            ${Math.round(apiEquivalent).toLocaleString("es")}
          </span>
          <span className="text-muted-foreground/60">en tokens</span>
        </div>
        {roi > 0 && (
          <div
            className="inline-flex items-baseline gap-1.5 rounded-md px-3 py-1.5"
            style={{
              background: "color-mix(in oklab, var(--ok) 10%, transparent)",
              border: "1px solid color-mix(in oklab, var(--ok) 30%, transparent)",
            }}
          >
            <span
              className="font-display text-2xl leading-none font-bold tabular-nums md:text-3xl"
              style={{ color: "var(--ok)" }}
            >
              {roi.toFixed(roi >= 10 ? 0 : 1)}×
            </span>
            <span className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
              ROI
            </span>
          </div>
        )}
      </div>
      <div
        className={`grid gap-2.5 ${subs.length >= 3 ? "grid-cols-2 sm:grid-cols-3" : subs.length === 2 ? "grid-cols-2" : "grid-cols-1"}`}
      >
        {subs.map((s) => (
          <div
            key={s.name}
            className="j-card-corner group relative overflow-hidden rounded-[10px] border p-3.5 pl-4 transition-colors hover:border-gold"
            style={{ borderColor: "var(--line)", background: "var(--hud-panel)" }}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-3 left-0 w-[2.5px] rounded-r-sm"
              style={{
                background:
                  "linear-gradient(180deg, rgba(255,212,0,0.75) 0%, rgba(255,212,0,0.25) 100%)",
                boxShadow: "0 0 8px rgba(255,212,0,0.35)",
              }}
            />
            <div className="relative mb-2.5 flex items-center gap-2.5">
              <div
                className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[6px]"
                style={{
                  background: `#${s.color}1f`,
                  boxShadow: `inset 0 0 0 1px #${s.color}55`,
                }}
              >
                <BrandLogo slug={s.slug} name={s.name} color={s.color} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12px] leading-tight font-semibold">{s.name}</div>
                <div className="truncate font-mono text-[9px] tracking-wider text-muted-foreground uppercase">
                  {s.tagline}
                </div>
              </div>
            </div>
            <div className="relative flex items-baseline justify-between">
              <EditablePrice
                value={getPrice(s.slug, s.detectedMonthly)}
                onChange={(p) => setPrice(s.slug, p)}
                accent="var(--gold)"
                // "crédito" solo aplica a pay-as-you-go (OpenRouter); en subs
                // sin precio detectable el CTA correcto es definirlo.
                nullLabel={s.status === "fallback" ? "crédito" : "definir →"}
              />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/* ---------- Tokenomics ---------- */

function BigStat({
  label,
  value,
  accent,
  icon: Icon,
}: {
  label: string;
  value: string;
  accent: string;
  icon: ComponentType<{ className?: string; style?: React.CSSProperties }>;
}) {
  return (
    <div
      className="relative overflow-hidden rounded-[8px] border p-3"
      style={{ borderColor: "var(--line)", background: "rgba(0,0,0,0.3)" }}
    >
      <div
        aria-hidden
        className="absolute -top-6 -right-6 h-16 w-16 rounded-full opacity-30 blur-2xl"
        style={{ background: accent }}
      />
      <div className="relative flex items-center gap-1.5 font-mono text-[9px] tracking-[0.18em] text-muted-foreground uppercase">
        <Icon className="h-3 w-3" style={{ color: accent }} />
        {label}
      </div>
      <div
        className="relative mt-1 font-display text-[17px] font-bold tabular-nums"
        style={{ color: accent, textShadow: `0 0 18px ${accent}55` }}
      >
        {value}
      </div>
    </div>
  );
}

function SpendPie({
  models,
  highlight,
  total,
  onHover,
}: {
  models: { name: string; color: string; share: number }[];
  highlight: string;
  total: number;
  onHover?: (name: string | null) => void;
}) {
  const cx = 100,
    cy = 100,
    r = 82,
    ir = 52;
  let cumulative = 0;
  const slices = models.map((m) => {
    const start = cumulative;
    cumulative += m.share;
    const end = cumulative;
    const a0 = start * Math.PI * 2 - Math.PI / 2;
    const a1 = end * Math.PI * 2 - Math.PI / 2;
    const large = end - start > 0.5 ? 1 : 0;
    const x0 = cx + r * Math.cos(a0),
      y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1),
      y1 = cy + r * Math.sin(a1);
    const xi0 = cx + ir * Math.cos(a0),
      yi0 = cy + ir * Math.sin(a0);
    const xi1 = cx + ir * Math.cos(a1),
      yi1 = cy + ir * Math.sin(a1);
    const d = `M${x0},${y0} A${r},${r} 0 ${large} 1 ${x1},${y1} L${xi1},${yi1} A${ir},${ir} 0 ${large} 0 ${xi0},${yi0} Z`;
    // leve desplazamiento hacia afuera del slice resaltado
    const mid = (a0 + a1) / 2;
    const dx = Math.cos(mid) * 4;
    const dy = Math.sin(mid) * 4;
    return { ...m, d, dx, dy, isHi: m.name === highlight };
  });
  const hi = slices.find((s) => s.isHi);
  return (
    <div className="relative mx-auto h-[210px] w-[210px]" onMouseLeave={() => onHover?.(null)}>
      <svg viewBox="0 0 200 200" className="h-full w-full overflow-visible">
        <defs>
          <filter id="pieGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {slices.map((s) => (
          <path
            key={s.name}
            d={s.d}
            fill={`#${s.color}`}
            opacity={s.isHi ? 1 : 0.32}
            stroke="rgba(0,0,0,0.6)"
            strokeWidth="0.6"
            filter={s.isHi ? "url(#pieGlow)" : undefined}
            transform={s.isHi ? `translate(${s.dx} ${s.dy})` : undefined}
            onMouseEnter={() => onHover?.(s.name)}
            style={{
              transition: "opacity 0.25s, transform 0.25s",
              cursor: onHover ? "pointer" : "default",
            }}
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <div className="font-mono text-[9px] tracking-wider text-muted-foreground uppercase">
          Total
        </div>
        <div className="font-display text-base font-bold tabular-nums">${money2(total)}</div>
        <div className="mt-1 max-w-[120px] truncate text-center text-[10px] text-muted-foreground">
          {highlight}
        </div>
        <div
          className="font-mono text-[10px] tabular-nums"
          style={{
            color: hi ? `#${hi.color}` : "var(--foreground)",
            textShadow: hi ? `0 0 10px #${hi.color}aa` : undefined,
          }}
        >
          {Math.round((hi?.share ?? 0) * 100)}%
        </div>
      </div>
    </div>
  );
}

/* ---------- Tira completa ---------- */

export function SpendStrip({
  ld,
  tokenEquivalent,
  spendSub,
  monthSpend,
}: {
  ld: any;
  tokenEquivalent: number;
  spendSub: string;
  monthSpend: number;
}) {
  const [spendView, setSpendView] = useState<"subscription" | "tokens">("subscription");
  const [expandedModel, setExpandedModel] = useState<string | null>(null);

  const liveModelSplit = ld?.modelSplit;
  const modelSplit: {
    name: string;
    slug: string;
    color: string;
    share: number;
    tagline: string;
  }[] = Array.isArray(liveModelSplit) && liveModelSplit.length > 0 ? liveModelSplit : [];

  return (
    <div
      className="rounded-[10px] border p-4 backdrop-blur-[3px]"
      style={{ borderColor: "var(--line)", background: "var(--hud-panel)" }}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-lg border p-0.5"
          style={{ borderColor: "var(--line)", background: "rgba(0,0,0,0.25)" }}
        >
          <button
            onClick={() => setSpendView("subscription")}
            className={`rounded-md px-3 py-1.5 font-mono text-[10px] tracking-wider uppercase transition-colors ${
              spendView === "subscription"
                ? "bg-gold/15 text-gold"
                : "text-muted-foreground hover:text-foreground/80"
            }`}
          >
            Suscripciones
          </button>
          <button
            onClick={() => setSpendView("tokens")}
            className={`rounded-md px-3 py-1.5 font-mono text-[10px] tracking-wider uppercase transition-colors ${
              spendView === "tokens"
                ? "bg-gold/15 text-gold"
                : "text-muted-foreground hover:text-foreground/80"
            }`}
          >
            Tokens · Equiv. API
          </button>
        </div>
        <div className="font-mono text-[10px] tabular-nums text-muted-foreground">
          {spendView === "subscription" ? (
            <>gasto mensual fijo</>
          ) : (
            <>
              ${money2(tokenEquivalent)} equivalente · {spendSub}
            </>
          )}
        </div>
      </div>

      {spendView === "subscription" && <SubscriptionStrip ld={ld} apiEquivalent={monthSpend} />}

      {spendView === "tokens" && modelSplit.length === 0 && (
        <div
          className="rounded-[10px] border border-dashed p-6 text-center text-[12px] text-muted-foreground"
          style={{ borderColor: "var(--line)" }}
        >
          Aún no detectamos uso por modelo. Corre una sesión de Claude Code y vuelve a correr{" "}
          <code className="text-foreground/80">bun run scripts/aggregate.ts</code> para poblar esta
          tira.
        </div>
      )}

      {spendView === "tokens" && modelSplit.length > 0 && (
        <>
          <div className="mb-3 flex items-start gap-1.5 text-[11px] text-muted-foreground">
            <Lightbulb className="mt-0.5 h-3 w-3 shrink-0 opacity-70" />
            <span>
              Estás en suscripción, así que estos no son montos facturados — es lo que la API medida
              te cobraría por los mismos tokens. El número demuestra que tu suscripción está
              pagando.
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {modelSplit.map((m) => {
              const dollars = tokenEquivalent * m.share;
              const isOpen = expandedModel === m.name;
              return (
                <button
                  key={m.name}
                  type="button"
                  onClick={() => setExpandedModel(isOpen ? null : m.name)}
                  className={`group relative overflow-hidden rounded-[10px] border p-3 text-left transition-all hover:-translate-y-0.5 ${
                    isOpen ? "border-gold ring-1 ring-gold/30" : "hover:border-gold/60"
                  }`}
                  style={{
                    borderColor: isOpen ? undefined : "var(--line)",
                    background: `radial-gradient(120% 80% at 0% 0%, #${m.color}22, rgba(0,0,0,0.3) 60%)`,
                  }}
                >
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -top-8 -right-8 h-20 w-20 rounded-full opacity-50 blur-2xl transition-opacity group-hover:opacity-80"
                    style={{ background: `#${m.color}` }}
                  />
                  <div className="relative mb-2 flex items-center gap-2.5">
                    <div
                      className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[6px]"
                      style={{
                        background: `#${m.color}1f`,
                        boxShadow: `inset 0 0 0 1px #${m.color}55`,
                      }}
                    >
                      <BrandLogo slug={m.slug} name={m.name} color={m.color} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] leading-tight font-semibold">
                        {m.name}
                      </div>
                      <div className="font-mono text-[9px] tracking-wider text-muted-foreground uppercase">
                        {m.tagline}
                      </div>
                    </div>
                    <ArrowUpRight
                      className={`h-3 w-3 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-90" : ""}`}
                    />
                  </div>
                  <div className="relative flex items-baseline justify-between">
                    <span className="font-display text-base font-bold tabular-nums">
                      ${money2(dollars)}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                      {Math.round(m.share * 100)}%
                    </span>
                  </div>
                  <div className="relative mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${m.share * 100}%`,
                        background: `linear-gradient(90deg, #${m.color}, #${m.color}88)`,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Tokenomics expander — solo lo real/derivado: $ equivalente, share y
          tokens estimados. Sin # de llamadas ni cache-hit (Claude Max no los
          expone) — mostrar eso sería inventar. */}
      {spendView === "tokens" &&
        expandedModel &&
        (() => {
          const m = modelSplit.find((x) => x.name === expandedModel);
          if (!m) return null;
          const dollars = tokenEquivalent * m.share;
          const { inRate, outRate } = modelRates(m);
          const inputTokens = ((dollars * 0.65) / inRate) * 1_000_000;
          const outputTokens = ((dollars * 0.35) / outRate) * 1_000_000;
          return (
            <div
              className="mt-3 rounded-[10px] border p-5 backdrop-blur"
              style={{
                borderColor: "var(--line)",
                background: `radial-gradient(120% 80% at 100% 0%, #${m.color}1f, rgba(0,0,0,0.4) 60%)`,
              }}
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div
                    className="relative flex h-7 w-7 items-center justify-center overflow-hidden rounded-[6px]"
                    style={{
                      background: `#${m.color}26`,
                      boxShadow: `inset 0 0 0 1px #${m.color}55`,
                    }}
                  >
                    <BrandLogo slug={m.slug} name={m.name} color={m.color} size="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-[12px] leading-tight font-semibold">
                      {m.name} · tokenomics
                    </div>
                    <div className="font-mono text-[10px] text-muted-foreground">
                      {spendSub} · ${money2(dollars)} de ${money2(tokenEquivalent)} total
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setExpandedModel(null)}
                  className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase hover:text-foreground"
                >
                  cerrar
                </button>
              </div>

              <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-[200px_1fr]">
                {/* Dona de participación — hover cambia el modelo resaltado */}
                <SpendPie
                  models={modelSplit}
                  highlight={m.name}
                  total={tokenEquivalent}
                  onHover={(name) => name && setExpandedModel(name)}
                />

                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    <BigStat
                      label="Equivalente API"
                      value={`$${money2(dollars)}`}
                      accent={`#${m.color}`}
                      icon={DollarSign}
                    />
                    <BigStat
                      label="Participación"
                      value={`${Math.round(m.share * 100)}%`}
                      accent={`#${m.color}`}
                      icon={ActivityIcon}
                    />
                    <BigStat
                      label="Tokens estim."
                      value={fmtTokens(inputTokens + outputTokens)}
                      accent={`#${m.color}`}
                      icon={Zap}
                    />
                  </div>

                  {/* Barra input vs output */}
                  <div>
                    <div className="mb-1.5 flex justify-between font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                      <span>Token flow</span>
                      <span className="tracking-normal normal-case tabular-nums">
                        <span className="text-foreground/80">{fmtTokens(inputTokens)} in</span>
                        <span className="mx-1.5">·</span>
                        <span className="text-foreground/80">{fmtTokens(outputTokens)} out</span>
                      </span>
                    </div>
                    <div className="relative flex h-2.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="relative h-full transition-all duration-700"
                        style={{
                          width: `${(inputTokens / (inputTokens + outputTokens)) * 100}%`,
                          background: `linear-gradient(90deg, #${m.color}ff 0%, #${m.color}cc 60%, #${m.color}88 100%)`,
                          boxShadow: `0 0 16px #${m.color}aa, inset 0 0 8px rgba(255,255,255,0.18)`,
                        }}
                      />
                      <div
                        className="h-full transition-all duration-700"
                        style={{
                          width: `${(outputTokens / (inputTokens + outputTokens)) * 100}%`,
                          background: `linear-gradient(90deg, #${m.color}66 0%, #${m.color}33 60%, #${m.color}11 100%)`,
                        }}
                      />
                      <div
                        aria-hidden
                        className="token-flow-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/3"
                        style={{
                          background:
                            "linear-gradient(90deg, transparent, rgba(255,255,255,0.35), transparent)",
                        }}
                      />
                    </div>
                    <div className="mt-1 text-[10px] text-muted-foreground">
                      Estimado de tu gasto real a tarifas API publicadas — no son llamadas medidas.
                    </div>
                  </div>

                  {/* Tarifas */}
                  <div
                    className="grid grid-cols-2 gap-3 border-t pt-3"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground">Tarifa entrada</span>
                      <span className="font-mono tabular-nums">${inRate}/M tok</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground">Tarifa salida</span>
                      <span className="font-mono tabular-nums">${outRate}/M tok</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
}
