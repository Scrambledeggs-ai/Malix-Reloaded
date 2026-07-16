/*
 * SuscripcionesMini — tira compacta del panel "agents" del prototipo:
 * solo las suscripciones REALES que el aggregator detectó, con su precio.
 * El detalle completo (EditablePrice, tokenomics) vive en /costo.
 *
 * Honestidad:
 *  - Misma detección que buildSubscriptionRows/SubscriptionStrip del v1 —
 *    cada fila exige evidencia (creds, OAuth, present). Cero tiles inventados.
 *  - Respeta motor-agentico-price-overrides (precio editado por el usuario
 *    en /costo) — leído post-mount para no romper la hidratación SSR.
 *  - Sin precio conocido → "Definir precio →", nunca un monto de relleno.
 */
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { HudTag } from "@/components/jarvis/hud";
import { useLiveData } from "@/lib/use-live-data";
import { claudeDetectedMonthly, usePlanOverride } from "@/lib/plan-override";
import { EmptyCard, SectionHead } from "./util";

interface SubRow {
  name: string;
  slug: string;
  color: string;
  /** Texto de precio ya resuelto (con override aplicado) o null → CTA. */
  priceLabel: string | null;
}

export function SuscripcionesMini() {
  const ld = useLiveData();
  // Plan de Claude corregible por el operador (Ajustes).
  const { override: planOverride } = usePlanOverride();

  // Overrides de precio del usuario (key INTOCABLE, solo lectura acá).
  // Post-mount: el primer render cliente debe ser idéntico al del server.
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("motor-agentico-price-overrides");
      if (raw) setOverrides(JSON.parse(raw) ?? {});
    } catch {
      /* sin overrides */
    }
  }, []);

  // Mientras live-data carga no afirmamos nada (ni subs ni empty state).
  if (ld?.__loading === true) return null;

  const effective = (slug: string, detected: number | null): number | null =>
    slug in overrides ? overrides[slug] : detected;

  const ldSubs = ld?.subscriptions ?? {};
  const rows: SubRow[] = [];

  // Claude — evidencia: creds en keychain, OAuth o plan detectado.
  const c = ldSubs?.claude;
  const claudeDetected =
    !!c && (Number(c?.credCount ?? 0) > 0 || c?.authMode === "oauth" || c?.plan);
  if (claudeDetected) {
    const monthly = effective("anthropic", claudeDetectedMonthly(c, planOverride));
    rows.push({
      name: planOverride || c?.plan || "Claude",
      slug: "anthropic",
      color: "#FF7A3D",
      priceLabel: monthly !== null ? `$${monthly.toLocaleString("es")}/mes` : null,
    });
  }

  // ChatGPT — OAuth o present.
  const g = ldSubs?.chatgpt;
  if (g && (g.hasOauth || g.present)) {
    const monthly = effective("openai", Number.isFinite(g?.monthlyPrice) ? g.monthlyPrice : null);
    rows.push({
      name: g?.plan ?? "ChatGPT",
      slug: "openai",
      color: "#10D49C",
      priceLabel: monthly !== null ? `$${monthly.toLocaleString("es")}/mes` : null,
    });
  }

  // Codex — facturación aparte de ChatGPT (mismo slug de override que v1).
  const cx = ldSubs?.codex;
  if (cx?.present) {
    const monthly = effective(
      "openai",
      Number.isFinite(cx?.monthlyPrice) && cx.monthlyPrice > 0 ? cx.monthlyPrice : null,
    );
    rows.push({
      name: cx?.plan ?? "Codex",
      slug: "codex",
      color: "#74AA9C",
      priceLabel: monthly !== null ? `$${monthly.toLocaleString("es")}/mes` : null,
    });
  }

  // Gemini y Perplexity — presencia por evidencia; sin precio hasta que el
  // usuario lo defina en /costo (mismos slugs de override que las tiles).
  const gm = ldSubs?.gemini;
  if (gm?.present) {
    const monthly = effective("googlegemini", null);
    rows.push({
      name: gm?.plan ?? "Google Gemini",
      slug: "googlegemini",
      color: "#5C9CFF",
      priceLabel: monthly !== null ? `$${monthly.toLocaleString("es")}/mes` : null,
    });
  }
  const px = ldSubs?.perplexity;
  if (px?.present) {
    const monthly = effective("perplexity", null);
    rows.push({
      name: px?.plan ?? "Perplexity",
      slug: "perplexity",
      color: "#20B8CD",
      priceLabel: monthly !== null ? `$${monthly.toLocaleString("es")}/mes` : null,
    });
  }

  // OpenRouter — pay-as-you-go: se muestra el crédito real, no un mensual.
  const or = ldSubs?.openrouter;
  if (or?.label) {
    const remaining = Number.isFinite(or?.limit_remaining) ? or.limit_remaining : null;
    rows.push({
      name: "OpenRouter",
      slug: "openrouter",
      color: "#7C8CFF",
      priceLabel:
        remaining !== null
          ? `$${remaining.toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} de crédito`
          : "pago por uso",
    });
  }

  return (
    <section>
      <SectionHead
        eyebrow="suscripciones"
        title="Lo que pagas"
        right={
          <Link
            to="/costo"
            className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:text-gold"
          >
            Detalle en Costo →
          </Link>
        }
      />
      {rows.length === 0 ? (
        <EmptyCard>
          No se detectaron suscripciones de IA todavía. Corre{" "}
          <code className="text-foreground/80">bun run aggregate</code> después de iniciar sesión en
          Claude / ChatGPT / OpenRouter.
        </EmptyCard>
      ) : (
        <div
          className="j-card-corner relative overflow-hidden rounded-[10px] border px-3.5 py-3 backdrop-blur-[3px]"
          style={{
            background: "var(--hud-panel)",
            borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
          }}
        >
          <span
            aria-hidden
            className="absolute inset-y-0 left-0 w-[3px]"
            style={{ background: "var(--gold)" }}
          />
          <HudTag>Suscripciones detectadas</HudTag>
          <div className="mt-1">
            {rows.map((s) => (
              <div
                key={`${s.slug}-${s.name}`}
                className="flex items-center gap-2.5 border-b py-2 last:border-b-0"
                style={{ borderColor: "var(--line)" }}
              >
                <span
                  aria-hidden
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: s.color, boxShadow: `0 0 6px ${s.color}` }}
                />
                <span className="min-w-0 flex-1 truncate text-[13px]">{s.name}</span>
                {s.priceLabel !== null ? (
                  <span className="shrink-0 font-mono text-[12px] text-gold tabular-nums">
                    {s.priceLabel}
                  </span>
                ) : (
                  <Link
                    to="/costo"
                    className="shrink-0 font-mono text-[11px] text-muted-foreground transition-colors hover:text-gold"
                  >
                    Definir precio →
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
