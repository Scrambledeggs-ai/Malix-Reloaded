/*
 * Derivaciones de datos de la capa Costo — funciones PURAS sobre el JSON
 * de live-data. v2 elimina la trampa de v1 (globals `let` a nivel de módulo
 * re-hidratados dentro del render de Home): acá cada helper recibe `ld`
 * explícito y los componentes lo obtienen de useLiveData() o por props.
 *
 * Regla transversal: cero números inventados — todo deriva de campos reales
 * del aggregator o el caller muestra un empty-state con instrucción.
 */

export interface DailyPoint {
  day: string;
  cost: number;
  runs: number;
  messages: number;
}

/* La actividad REAL de 7 días = suma de daily[].messages. El campo
   summary.messagesLast7d trae el contador de la VENTANA semanal de Claude
   Max (rate-limit), NO la actividad real — solo sirve de fallback cuando
   daily[] viene vacío (mismo contrato que v1). */
export function messages7d(ld: any): number {
  const dl = Array.isArray(ld?.daily) ? ld.daily : [];
  if (dl.length === 0) return Number(ld?.summary?.messagesLast7d ?? 0);
  return dl.slice(-7).reduce((a: number, d: any) => a + (Number(d?.messages) || 0), 0);
}

/* Estados de datos (gate de honestidad central de v1, intacto):
   __loading suprime el estado demo mientras el fetch está en vuelo para
   que ningún badge/sparkline "flashee" antes de tener la respuesta real. */
export function dataFlags(ld: any): {
  isDemoData: boolean;
  hasRealActivity: boolean;
} {
  const isDemoData = ld?.isExample === true && ld?.__loading !== true;
  const hasRealActivity = !isDemoData && Number(ld?.summary?.totalAssistantMessages ?? 0) > 0;
  return { isDemoData, hasRealActivity };
}

/* Serie diaria real para sparklines + ventanas de gasto. Sin daily[] real
   devuelve [] (NO mock): el gasto equivalente cae a $0 honesto. */
export function computeUsageDaily(ld: any): DailyPoint[] {
  return Array.isArray(ld?.daily) && ld.daily.length > 0
    ? ld.daily.map((d: any) => {
        const msgs = Number(d?.messages) || 0;
        return {
          day: String(d?.day ?? ""),
          cost: Number(d?.cost) || 0,
          // Días sin mensajes quedan en 0, nunca backfilled (mismo guard que activity.tsx).
          runs: msgs > 0 ? Math.max(1, Math.round(msgs / 6)) : 0,
          messages: msgs,
        };
      })
    : [];
}

/* ---------- Suscripciones detectadas ---------- */

/* Tile de la tira de suscripciones. Solo se emite cuando hay evidencia
   real en disco (misma detección que v1) — sin tiles inventados. */
export interface SubTile {
  name: string;
  slug: string;
  color: string;
  detectedMonthly: number | null;
  tagline: string;
  status: "active" | "fallback";
}

export function detectSubscriptions(ld: any): SubTile[] {
  const ldSubs = ld?.subscriptions ?? {};
  const subs: SubTile[] = [];

  const claudeSub = ldSubs?.claude;
  const claudeDetected =
    !!claudeSub &&
    (Number(claudeSub?.credCount ?? 0) > 0 || claudeSub?.authMode === "oauth" || claudeSub?.plan);
  if (claudeDetected) {
    subs.push({
      name: claudeSub?.plan ?? "Claude",
      slug: "anthropic",
      color: "FF7A3D",
      detectedMonthly: Number.isFinite(claudeSub?.monthlyPrice) ? claudeSub.monthlyPrice : null,
      tagline:
        claudeSub?.authMode === "oauth"
          ? "Anthropic · OAuth"
          : Array.isArray(claudeSub?.evidence) && claudeSub.evidence.length > 0
            ? `Anthropic · ${claudeSub.evidence[0]}`
            : "Anthropic",
      status: "active",
    });
  }

  if (ldSubs?.chatgpt?.hasOauth || ldSubs?.chatgpt?.present) {
    subs.push({
      name: ldSubs?.chatgpt?.plan ?? "ChatGPT",
      slug: "openai",
      color: "10D49C",
      detectedMonthly: Number.isFinite(ldSubs?.chatgpt?.monthlyPrice)
        ? ldSubs.chatgpt.monthlyPrice
        : null,
      tagline: "OpenAI · Suscripción ChatGPT",
      status: "active",
    });
  }

  // Codex (agente CLI de OpenAI) factura aparte de ChatGPT
  const codexSub = ldSubs?.codex;
  if (codexSub?.present) {
    subs.push({
      name: codexSub?.plan ?? "Codex",
      slug: "openai",
      color: "74AA9C",
      detectedMonthly:
        Number.isFinite(codexSub?.monthlyPrice) && codexSub.monthlyPrice > 0
          ? codexSub.monthlyPrice
          : null,
      tagline: "OpenAI · Agente CLI",
      status: "active",
    });
  }

  // Gemini y Perplexity: presencia por evidencia local; el aggregator no
  // conoce el tier → precio null hasta que el usuario lo defina (lápiz).
  const geminiSub = ldSubs?.gemini;
  if (geminiSub?.present) {
    subs.push({
      name: geminiSub?.plan ?? "Google Gemini",
      slug: "googlegemini",
      color: "5C9CFF",
      detectedMonthly: null,
      tagline:
        Array.isArray(geminiSub?.evidence) && geminiSub.evidence.length > 0
          ? `Google · ${geminiSub.evidence[0]}`
          : "Google",
      status: "active",
    });
  }

  const pplxSub = ldSubs?.perplexity;
  if (pplxSub?.present) {
    subs.push({
      name: pplxSub?.plan ?? "Perplexity",
      slug: "perplexity",
      color: "20B8CD",
      detectedMonthly: null,
      tagline:
        Array.isArray(pplxSub?.evidence) && pplxSub.evidence.length > 0
          ? `Perplexity · ${pplxSub.evidence[0]}`
          : "Perplexity",
      status: "active",
    });
  }

  const orLabel = ldSubs?.openrouter?.label;
  if (orLabel) {
    const orRemaining = Number.isFinite(ldSubs?.openrouter?.limit_remaining)
      ? ldSubs.openrouter.limit_remaining
      : null;
    subs.push({
      name: "OpenRouter",
      slug: "openrouter",
      color: "7C8CFF",
      detectedMonthly: null,
      tagline:
        orRemaining !== null
          ? `Pay-as-you-go · $${orRemaining.toFixed(2)} de crédito`
          : `Pay-as-you-go · ${orLabel}`,
      status: "fallback",
    });
  }

  return subs;
}

/* Filas del desglose (tab Suscripciones de SpendExpansion) — construidas
   SOLO desde liveData.subscriptions. El usuario solo ve lo que realmente
   está en su máquina. `monthly` es el precio EFECTIVO (override del usuario
   > detectado) resuelto vía getPrice con los MISMOS slugs que el KPI héroe
   (Claude "anthropic", ChatGPT+Codex "openai") — si el desglose usara el
   precio crudo del aggregator, mostraría un número distinto al héroe y la
   resta spendValue − subsFixed fabricaría gasto variable inexistente. */
export interface SubscriptionRow {
  name: string;
  slug: string;
  color: string;
  monthly: number | null;
  plan: string;
  usage: string;
  tip: string;
}

type GetPrice = (slug: string, detectedPrice: number | null) => number | null;
const rawPrice: GetPrice = (_slug, detectedPrice) => detectedPrice;

export function buildSubscriptionRows(ld: any, getPrice: GetPrice = rawPrice): SubscriptionRow[] {
  const ldSubs = ld?.subscriptions ?? {};
  const rows: SubscriptionRow[] = [];

  const c = ldSubs?.claude;
  const claudeDetected =
    !!c && (Number(c?.credCount ?? 0) > 0 || c?.authMode === "oauth" || c?.plan);
  if (claudeDetected) {
    const monthly = getPrice("anthropic", Number.isFinite(c?.monthlyPrice) ? c.monthlyPrice : null);
    rows.push({
      name: c?.plan ?? "Claude",
      slug: "anthropic",
      color: "FF8A4C",
      monthly,
      plan: monthly !== null ? `$${monthly} / mes` : "Suscripción",
      usage:
        Array.isArray(c?.evidence) && c.evidence.length > 0
          ? c.evidence.slice(0, 2).join(" · ")
          : c?.authMode === "oauth"
            ? "Credenciales OAuth presentes"
            : "Detectado",
      tip: "El detalle de plan + tip aparecerá aquí cuando el aggregator suba métricas por ventana.",
    });
  }

  const g = ldSubs?.chatgpt;
  if (g && (g.hasOauth || g.present)) {
    const monthly = getPrice("openai", Number.isFinite(g?.monthlyPrice) ? g.monthlyPrice : null);
    rows.push({
      name: g?.plan ?? "ChatGPT",
      slug: "openai",
      color: "10D49C",
      monthly,
      plan: monthly !== null ? `$${monthly} / mes` : "Suscripción",
      usage: "Suscripción ChatGPT",
      tip: "Haz clic en el precio de la card para editar tu costo mensual.",
    });
  }

  const cx = ldSubs?.codex;
  if (cx?.present) {
    const monthly = getPrice(
      "openai",
      Number.isFinite(cx?.monthlyPrice) && cx.monthlyPrice > 0 ? cx.monthlyPrice : null,
    );
    rows.push({
      name: cx?.plan ?? "Codex",
      slug: "openai",
      color: "74AA9C",
      monthly,
      plan: monthly !== null ? `$${monthly} / mes` : "Definir precio →",
      usage: "Agente CLI de OpenAI (facturación aparte)",
      tip: "Codex tiene sus propios rate limits separados de ChatGPT.",
    });
  }

  const gm = ldSubs?.gemini;
  if (gm?.present) {
    const monthly = getPrice("googlegemini", null);
    rows.push({
      name: gm?.plan ?? "Google Gemini",
      slug: "googlegemini",
      color: "5C9CFF",
      monthly,
      plan: monthly !== null ? `$${monthly} / mes` : "Definir precio →",
      usage:
        Array.isArray(gm?.evidence) && gm.evidence.length > 0 ? gm.evidence[0] : "Detectado",
      tip: "Haz clic en el precio para poner lo que pagas de Gemini (o 0 si usas el tier gratis).",
    });
  }

  const px = ldSubs?.perplexity;
  if (px?.present) {
    const monthly = getPrice("perplexity", null);
    rows.push({
      name: px?.plan ?? "Perplexity",
      slug: "perplexity",
      color: "20B8CD",
      monthly,
      plan: monthly !== null ? `$${monthly} / mes` : "Definir precio →",
      usage:
        Array.isArray(px?.evidence) && px.evidence.length > 0 ? px.evidence[0] : "Detectado",
      tip: "Haz clic en el precio para poner lo que pagas de Perplexity (o 0 si usas el plan gratis).",
    });
  }

  const or = ldSubs?.openrouter;
  if (or?.label) {
    const remaining = Number.isFinite(or?.limit_remaining) ? or.limit_remaining : null;
    rows.push({
      name: "OpenRouter",
      slug: "openrouter",
      color: "EAB308",
      monthly: null,
      plan: "Pay-as-you-go",
      usage: remaining !== null ? `$${remaining.toFixed(2)} de crédito` : "Clave API en env",
      tip: "Ideal para DeepSeek y routing de fallback.",
    });
  }

  return rows;
}

/* ---------- Tokenomics ---------- */

/* Tarifas API publicadas por MTok (misma tabla que v1). Sirven para el
   equivalente estimado — NUNCA se presentan como llamadas medidas (el
   disclaimer del expander lo aclara textual). */
export function modelRates(m: { name: string; tagline: string }): {
  inRate: number;
  outRate: number;
} {
  const inRate =
    m.tagline === "Anthropic" && m.name.includes("Opus")
      ? 15
      : m.tagline === "Anthropic"
        ? 3
        : m.tagline === "OpenAI"
          ? 2.5
          : m.tagline === "Google"
            ? 1.25
            : 0.27;
  const outRate =
    m.tagline === "Anthropic" && m.name.includes("Opus")
      ? 75
      : m.tagline === "Anthropic"
        ? 15
        : m.tagline === "OpenAI"
          ? 10
          : m.tagline === "Google"
            ? 5
            : 1.1;
  return { inRate, outRate };
}

export function fmtTokens(n: number): string {
  return n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(2)}M`
    : n >= 1_000
      ? `${(n / 1_000).toFixed(1)}K`
      : Math.round(n).toString();
}
