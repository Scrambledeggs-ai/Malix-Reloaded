/*
 * /share v2 JARVIS — restyle visual de la tarjeta compartible.
 * EL CÁLCULO NO SE TOCA: mismo denominador que el flatTotal del home
 * (overrides + slugs anthropic/openai + Codex, sin OpenRouter) y misma
 * ventana 28d de daily[].cost con fallback valueExtracted7d×4 — decisión
 * deliberada y documentada; si cambia en el home, cambia acá también.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Copy, Download, Camera } from "lucide-react";
import { useLiveData } from "@/lib/use-live-data";
import { usePriceOverrides } from "@/hooks/use-price-overrides";
import { claudeDetectedMonthly, usePlanOverride } from "@/lib/plan-override";
import { StageCorners } from "@/components/jarvis/hud";
import imperioLogo from "@/assets/imperio-logo.webp";

/* Stat del pie de la tarjeta — label mono + valor Orbitron. Declarado antes
   de su uso (regla del code-split de TanStack Router). */
function CardStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div
        className="mb-1 text-[11px] uppercase tracking-[0.18em]"
        style={{ color: "rgba(240,236,224,0.45)", fontFamily: "var(--font-mono)" }}
      >
        {label}
      </div>
      <div
        className="text-[26px] font-bold tabular-nums"
        style={{ color: "#F0ECE0", fontFamily: "var(--font-display)" }}
      >
        {value}
      </div>
    </div>
  );
}

export const Route = createFileRoute("/share")({
  head: () => ({
    meta: [
      { title: "Compartir — Motor Agéntico" },
      {
        name: "description",
        content: "Tarjeta de 1200×630 con el ROI de tus suscripciones de IA.",
      },
    ],
  }),
  component: SharePage,
});

function SharePage() {
  const ld = useLiveData();
  // Badge demo solo con data de ejemplo real, nunca durante __loading.
  const isDemo = ld?.isExample === true && !ld?.__loading;
  const { getPrice } = usePriceOverrides();
  const { override: planOverride } = usePlanOverride();

  // Sum only subscriptions we actually detected on disk. Don't pad the
  // total with assumed services the user might not have — the share card
  // is a public statement, it has to be defensible.
  const claudeSub = ld?.subscriptions?.claude;
  const claudeDetected =
    !!claudeSub &&
    (Number(claudeSub?.credCount ?? 0) > 0 || claudeSub?.authMode === "oauth" || claudeSub?.plan);
  const chatgptPresent =
    ld?.subscriptions?.chatgpt?.hasOauth || ld?.subscriptions?.chatgpt?.present;
  // Codex (CLI de OpenAI) factura aparte de ChatGPT — el home lo incluye, así
  // que acá también, o el ROI diverge entre páginas.
  const codexSub = ld?.subscriptions?.codex;
  const codexPresent = !!codexSub?.present;
  // Denominador IDÉNTICO al del home (flatTotal): respeta los
  // price-overrides del usuario (mismo hook/LS key) y suma las MISMAS subs con
  // los MISMOS slugs (Claude "anthropic", ChatGPT+Codex "openai"). OpenRouter es
  // pay-as-you-go (sin precio fijo) → no entra. Antes share usaba el precio crudo
  // del aggregator e ignoraba overrides+Codex → la tarjeta pública mostraba un ROI
  // distinto al dashboard apenas el miembro editaba un precio o tenía Codex.
  const subsTotal =
    (claudeDetected
      ? (getPrice("anthropic", claudeDetectedMonthly(claudeSub, planOverride)) ?? 0)
      : 0) +
    (chatgptPresent
      ? (getPrice(
          "openai",
          Number.isFinite(ld?.subscriptions?.chatgpt?.monthlyPrice)
            ? ld.subscriptions.chatgpt.monthlyPrice
            : null,
        ) ?? 0)
      : 0) +
    (codexPresent
      ? (getPrice(
          "openai",
          Number.isFinite(codexSub?.monthlyPrice) && codexSub.monthlyPrice > 0
            ? codexSub.monthlyPrice
            : null,
        ) ?? 0)
      : 0) +
    // Gemini y Perplexity con el MISMO criterio que el home: solo suman si
    // el usuario definió su precio (sin precio detectable no se fabrica).
    (ld?.subscriptions?.gemini?.present ? (getPrice("googlegemini", null) ?? 0) : 0) +
    (ld?.subscriptions?.perplexity?.present ? (getPrice("perplexity", null) ?? 0) : 0);
  // ROI de suscripción: MISMA base que el dashboard (home) — suma real del costo
  // equivalente-API de los últimos 28 días desde daily[].cost. Antes extrapolaba
  // 7d→30d, lo que daba un número distinto al del home (105× vs 99×).
  const valueMonthly: number = (() => {
    const dl = Array.isArray(ld?.daily) ? ld.daily : [];
    if (dl.length)
      return dl.slice(-28).reduce((a: number, d: any) => a + (Number(d?.cost) || 0), 0);
    return Number.isFinite(ld?.summary?.valueExtracted7d)
      ? (ld.summary.valueExtracted7d as number) * 4
      : 0;
  })();
  const roi = subsTotal > 0 ? valueMonthly / subsTotal : 0;
  const roiClean = roi >= 10 ? Math.round(roi) : Number(roi.toFixed(1));

  // Actividad 7d real desde daily[] (summary.messagesLast7d trae el contador de
  // la ventana de Claude Max, no la actividad real).
  const messages: number = (() => {
    const dl = Array.isArray(ld?.daily) ? ld.daily : [];
    if (dl.length)
      return dl.slice(-7).reduce((a: number, d: any) => a + (Number(d?.messages) || 0), 0);
    return Number.isFinite(ld?.summary?.messagesLast7d) ? ld.summary.messagesLast7d : 0;
  })();
  const projects: number = Number.isFinite(ld?.summary?.projectsTracked)
    ? ld.summary.projectsTracked
    : 0;

  // Sin base de suscripción o sin actividad, el texto sería un brag de
  // "$0 / 0× ROI" — no hay nada defendible que compartir todavía.
  const hasRoi = subsTotal > 0 && valueMonthly > 0;

  const shareText = `Extraje ~$${Math.round(valueMonthly).toLocaleString("es")} de trabajo desde $${subsTotal.toLocaleString("es")}/mes de suscripciones de IA en los últimos 28 días. ${roiClean}× ROI.\n\nMi panel de uso: ${messages.toLocaleString("es")} mensajes en los últimos 7 días, ${projects} proyectos.\n\nMotor Agéntico — cockpit local de operador, solo lectura.`;
  const [copied, setCopied] = useState(false);
  const [tipShown, setTipShown] = useState(false);

  const copy = () => {
    navigator.clipboard?.writeText(shareText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col items-center justify-center px-4 py-12">
      <div className="section-band mb-3 w-full max-w-3xl justify-center">
        <div className="eyebrow">// tarjeta para compartir</div>
      </div>
      <h1 className="mb-3 text-center font-display text-3xl font-bold tracking-tight md:text-4xl">
        Muestra tu ROI con IA.
      </h1>
      <div className="mb-7 flex max-w-xl items-center gap-3 text-center font-mono text-[11px] leading-relaxed text-muted-foreground">
        <Camera className="h-4 w-4 shrink-0" />
        <span>
          Toma una captura de la tarjeta de abajo — 1200 × 630 px para vistas previas de OG, Twitter
          y LinkedIn.
        </span>
        {isDemo && (
          <span
            className="shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.18em]"
            style={{
              background: "color-mix(in oklab, var(--gold) 14%, transparent)",
              color: "var(--gold-hi)",
              borderColor: "color-mix(in oklab, var(--gold) 30%, transparent)",
            }}
          >
            DATOS DEMO
          </span>
        )}
      </div>

      {/* La tarjeta compartible — 1200×630 exactos a zoom 1× (contrato del
          formato OG; estilos inline y px absolutos a propósito). */}
      <div
        id="share-card"
        className="relative shrink-0 overflow-hidden rounded-2xl shadow-2xl"
        style={{
          width: 1200,
          height: 630,
          maxWidth: "100%",
          border: "1px solid rgba(245,179,1,0.25)",
          background: "radial-gradient(120% 90% at 0% 0%, #1a1206 0%, #0d0a04 45%, #050505 100%)",
          fontFamily: "var(--font-sans), ui-sans-serif, system-ui, sans-serif",
        }}
      >
        {/* Glow dorado dominante + verde (positivo) — paleta JARVIS */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 -right-32 h-[500px] w-[500px] rounded-full opacity-40 blur-[80px]"
          style={{
            background: "radial-gradient(circle, #F5B301 0%, #6b4e0a 60%, transparent 100%)",
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-40 -left-40 h-[420px] w-[420px] rounded-full opacity-20 blur-[80px]"
          style={{ background: "radial-gradient(circle, #36d98a 0%, transparent 70%)" }}
        />
        {/* Dot-grid decorativo (textura HUD, no afirma datos) */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage: "radial-gradient(circle, rgba(245,179,1,0.14) 1px, transparent 1px)",
            backgroundSize: "22px 22px",
          }}
        />
        <StageCorners className="m-4" />

        <div
          className="relative flex h-full flex-col justify-between p-14"
          style={{ color: "#F0ECE0" }}
        >
          {/* Header — branding */}
          <div className="flex items-center gap-3">
            <img
              src={imperioLogo}
              alt="Motor Agéntico"
              className="h-11 w-11 object-contain"
              style={{ filter: "drop-shadow(0 4px 12px rgba(245,179,1,0.45))" }}
            />
            <div
              className="text-[14px] font-bold uppercase tracking-[0.24em]"
              style={{ color: "rgba(240,236,224,0.85)", fontFamily: "var(--font-display)" }}
            >
              Motor Agéntico
            </div>
          </div>

          {/* Hero numbers */}
          <div>
            <div
              className="mb-3 text-[16px] uppercase tracking-[0.28em]"
              style={{ color: "rgba(245,179,1,0.75)", fontFamily: "var(--font-mono)" }}
            >
              ROI de suscripción
            </div>
            <div className="flex flex-wrap items-baseline gap-5">
              <div
                className="text-[120px] leading-[0.92] font-black tabular-nums"
                style={{
                  color: "#FFD400",
                  fontFamily: "var(--font-display)",
                  textShadow: "0 8px 28px rgba(245,179,1,0.35)",
                }}
              >
                {roiClean}×
              </div>
              <div
                className="max-w-[620px] text-[28px] leading-tight font-medium"
                style={{ color: "rgba(240,236,224,0.92)" }}
              >
                <span className="tabular-nums">
                  ${Math.round(valueMonthly).toLocaleString("es")}
                </span>
                <span style={{ color: "rgba(240,236,224,0.55)" }}> de trabajo extraído de </span>
                <span className="tabular-nums">${subsTotal.toLocaleString("es")}/mes</span>
                <span style={{ color: "rgba(240,236,224,0.55)" }}> en suscripciones de IA</span>
              </div>
            </div>
          </div>

          {/* Footer — supporting numbers */}
          <div className="flex items-end justify-between gap-6">
            <div className="flex gap-12">
              <CardStat label="Mensajes · 7d" value={messages.toLocaleString("es")} />
              <CardStat label="Proyectos" value={projects.toString()} />
              <CardStat label="Plan" value={claudeSub?.plan ?? (claudeDetected ? "Claude" : "—")} />
            </div>
            <div
              className="max-w-[320px] text-right text-[13px] leading-snug"
              style={{ color: "rgba(240,236,224,0.55)", fontFamily: "var(--font-mono)" }}
            >
              Cockpit local de solo lectura para tu stack de IA. Construido con Claude Code.
            </div>
          </div>
        </div>
      </div>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <button
          onClick={copy}
          disabled={!hasRoi}
          title={hasRoi ? undefined : "Corre `bun run aggregate` y vuelve cuando tengas actividad."}
          className="inline-flex items-center gap-2 rounded-md border px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider transition-colors hover:border-gold hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-[color:var(--line)]"
          style={{ borderColor: "var(--line)", background: "var(--hud-panel)" }}
        >
          <Copy className="h-4 w-4" />
          {copied ? "¡Copiado!" : "Copiar texto"}
        </button>
        <button
          onClick={() => setTipShown((s) => !s)}
          className="inline-flex items-center gap-2 rounded-md border px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider transition-colors hover:border-gold hover:text-foreground"
          style={{ borderColor: "var(--line)", background: "var(--hud-panel)" }}
        >
          <Download className="h-4 w-4" />
          Cómo guardar como PNG
        </button>
      </div>

      {tipShown && (
        <div
          className="mt-4 max-w-xl rounded-[10px] border p-4 text-center text-[13px] leading-relaxed text-muted-foreground"
          style={{ borderColor: "var(--line)", background: "var(--hud-panel)" }}
        >
          {/Win/i.test(typeof navigator !== "undefined" ? navigator.userAgent : "") ? (
            <>
              <strong className="text-foreground">Windows:</strong> <kbd>Win+Shift+S</kbd>, elige
              recorte rectangular y captura la tarjeta. Queda en tu portapapeles (pégala donde
              quieras).
            </>
          ) : (
            <>
              <strong className="text-foreground">macOS:</strong> <kbd>⌘⇧4</kbd>, luego{" "}
              <kbd>Espacio</kbd>, y clic en la tarjeta. La captura cae en tu Escritorio a exactos
              1200×630.
            </>
          )}
          <div className="mt-2">
            <strong className="text-foreground">DevTools del navegador:</strong> Clic derecho en la
            tarjeta → Inspeccionar → en DevTools, clic derecho en el nodo <code>#share-card</code> →
            Capturar screenshot del nodo.
          </div>
        </div>
      )}
    </div>
  );
}
