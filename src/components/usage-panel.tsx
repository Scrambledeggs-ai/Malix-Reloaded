/*
 * UsagePanel — ventanas de uso en vivo por suscripción (sección 15 del
 * contrato v1, restyleado al HUD JARVIS en v2; solo la capa Costo lo monta).
 *
 * Inventario preservado TAL CUAL de v1:
 *  - Ventanas 5h/semanal/crédito reales del aggregator; una ventana sin
 *    medición se marca `unmeasured` → "uso no medido aún" (nunca un 0 que
 *    parezca data real).
 *  - Reset windows "—" (el aggregator aún no emite resets reales — no se
 *    inventan countdowns exactos).
 *  - Botón refresh → /__token + /__refresh_data + invalidate de React Query.
 *  - Empty state con la instrucción exacta (aggregate.ts tras login).
 */
import { useEffect, useMemo, useState } from "react";
import { Clock, KeyRound, RefreshCw, ShieldCheck, Wallet } from "lucide-react";
import { useLiveData, useRefreshLiveData } from "@/lib/use-live-data";
import { applyPlanToWindow, usePlanOverride } from "@/lib/plan-override";
import { HudBar, HudTag } from "@/components/jarvis/hud";
import claudeLogoPng from "@/assets/claude-logo.webp";
import openaiLogoPng from "@/assets/logos/openai.png";
import openrouterLogoPng from "@/assets/logos/openrouter.webp";

const ANTHROPIC_ORANGE = "#FF8A4C";
const OPENAI_GREEN = "#10D49C";
const OPENROUTER_BLUE = "#7C8CFF";

type Service = "Claude" | "ChatGPT" | "OpenRouter";

interface UsageWindow {
  label: string; // "Límite 5h" | "Semanal · …" | crédito
  used: number;
  cap: number;
  unit: "msgs" | "$";
  pct: number;
  resetIn: string;
  // True cuando el aggregator aún no puede medir esta ventana — se muestra
  // "uso no medido aún" en vez de un 0 que parece data real.
  unmeasured?: boolean;
}

interface ServiceUsage {
  service: Service;
  brand: string;
  slug: string;
  plan: string;
  authBadge: string;
  authIcon: typeof KeyRound;
  windows: UsageWindow[];
}

// Los reset windows reales todavía no los emite el aggregator (requeriría
// leer el estado de cuota por cuenta de Anthropic/OpenAI). Los etiquetamos
// "—" para no inventar countdowns exactos. Cuando el aggregator empiece a
// exponer resets reales, se cablean acá.
function fiveHourReset(): string {
  return "—";
}
function weeklyReset(): string {
  return "—";
}

function buildServices(liveData: any): ServiceUsage[] {
  const out: ServiceUsage[] = [];

  const cw = liveData?.usage?.claudeWindow as any;
  if (cw) {
    // Multi-ventana si el aggregator la emite; formato viejo como fallback.
    const multiWindows: UsageWindow[] = cw.windows
      ? cw.windows.map((w: any) => ({
          label: w.label,
          used: w.used,
          cap: w.cap,
          unit: "msgs" as const,
          pct: w.pct,
          resetIn: w.label.startsWith("5") ? fiveHourReset() : weeklyReset(),
        }))
      : [
          {
            label: "5h",
            used: cw.messagesUsed,
            cap: cw.messageCap,
            unit: "msgs" as const,
            pct: cw.pctUsed,
            resetIn: fiveHourReset(),
          },
        ];

    out.push({
      service: "Claude",
      brand: ANTHROPIC_ORANGE,
      slug: "anthropic",
      plan: cw.plan,
      authBadge: cw.authMode === "oauth" ? "OAuth" : "API key",
      authIcon: cw.authMode === "oauth" ? ShieldCheck : KeyRound,
      windows: multiWindows,
    });
  }

  const gw = liveData?.usage?.chatgptWindow as any;
  if (gw) {
    // ChatGPT se muestra siempre que se detecta — la fila confirma que la
    // suscripción está conectada. El aggregator aún no parsea los archives
    // de Codex: emite messagesUsed null (runs viejos: 0 con nota "not
    // parsed"). En ambos casos la ventana se marca unmeasured.
    const unmeasured =
      gw.messagesUsed == null ||
      (gw.messagesUsed === 0 && typeof gw.note === "string" && gw.note.includes("not parsed"));
    out.push({
      service: "ChatGPT",
      brand: OPENAI_GREEN,
      slug: "openai",
      plan: gw.plan,
      authBadge: gw.hasOauth ? "OAuth" : gw.hasApiKey ? "API key" : "—",
      authIcon: gw.hasOauth ? ShieldCheck : KeyRound,
      windows: [
        {
          label: "3h",
          used: gw.messagesUsed ?? 0,
          cap: gw.messageCap,
          unit: "msgs",
          pct: unmeasured ? 0 : gw.pctUsed,
          resetIn: fiveHourReset(),
          unmeasured,
        },
      ],
    });
  }

  const or = liveData?.usage?.openrouter as any;
  if (or) {
    const used = or.usage ?? 0;
    const limit = or.limit ?? 0;
    const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
    const remaining = Math.max(0, limit - used);
    out.push({
      service: "OpenRouter",
      brand: OPENROUTER_BLUE,
      slug: "openrouter",
      plan: "Pago por uso",
      authBadge: "API key",
      authIcon: KeyRound,
      windows: [
        {
          label: `Crédito · $${remaining.toFixed(2)} de $${limit}`,
          used,
          cap: limit,
          unit: "$",
          pct,
          resetIn: "—",
        },
      ],
    });
  }

  return out;
}

function fmt(value: number, unit: "msgs" | "$") {
  if (unit === "$") return `$${value.toFixed(value < 10 ? 2 : 0)}`;
  return value.toLocaleString("es");
}

export function UsagePanel() {
  const liveData = useLiveData();
  const refreshLiveData = useRefreshLiveData();
  // Plan de Claude corregible por el operador (Ajustes): remapea nombre y
  // caps de las ventanas ANTES de armar los services — los "usados" siguen
  // siendo la medición real, solo cambian los límites del plan elegido.
  const { override } = usePlanOverride();
  const services = useMemo(() => {
    const cw = liveData?.usage?.claudeWindow;
    const ld =
      override && cw
        ? {
            ...liveData,
            usage: { ...liveData.usage, claudeWindow: applyPlanToWindow(cw, override) },
          }
        : liveData;
    return buildServices(ld);
  }, [liveData, override]);
  const [syncTime, setSyncTime] = useState<string>("");

  useEffect(() => {
    const generated = new Date(liveData?.generatedAt || Date.now());
    const time = generated.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    // Hora sola únicamente si el snapshot es de HOY — un generatedAt viejo
    // mostrado como "09:00 PM" parecería de hace minutos. Si es de otro día,
    // anteponer la fecha ("1 ene · 09:00 PM").
    const today = new Date();
    const sameDay =
      generated.getFullYear() === today.getFullYear() &&
      generated.getMonth() === today.getMonth() &&
      generated.getDate() === today.getDate();
    setSyncTime(
      sameDay
        ? time
        : `${generated.toLocaleDateString("es", { day: "numeric", month: "short" })} · ${time}`,
    );
  }, [liveData]);

  const [refreshing, setRefreshing] = useState(false);
  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      // Pide el token per-run al endpoint loopback-only /__token y lo manda
      // como X-Claude-OS-Token: el dev server rechaza cualquier POST a
      // /__refresh_data sin él, así una tab o extensión maliciosa no puede
      // disparar el aggregator (que escanea ~/.claude/, decodifica JWTs y
      // corre `security dump-keychain`).
      let token: string | null = null;
      try {
        const t = await fetch("/__token");
        if (t.ok) token = (await t.json()).token ?? null;
      } catch {
        /* ignorar — el server puede no exponerlo en builds prod */
      }
      const res = await fetch("/__refresh_data", {
        method: "POST",
        headers: token ? { "X-Claude-OS-Token": token } : {},
      }).catch(() => null);
      if (!res || !res.ok) {
        // Fallback: recargar la página (re-corre seed:data)
        window.location.reload();
        return;
      }
      // Recargar la data vía React Query en vez de recargar la página
      refreshLiveData();
    } catch {
      refreshLiveData();
    }
  };

  return (
    <section className="relative">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <HudTag>// uso en vivo</HudTag>
          <h2 className="mt-1 font-display text-[13px] font-bold tracking-[0.15em] text-gold uppercase">
            Límites y ventanas del plan
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <div
            className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground/70 uppercase"
            suppressHydrationWarning
          >
            {syncTime ? `Sync · ${syncTime}` : "Sync"}
            {/* timestamp se mantiene técnico */}
          </div>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1.5 font-mono text-[10px] tracking-wider text-muted-foreground uppercase transition-all hover:border-gold hover:text-gold disabled:opacity-50"
            style={{ borderColor: "var(--line)", background: "rgba(0,0,0,0.25)" }}
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Actualizando…" : "Actualizar"}
          </button>
        </div>
      </div>

      <div
        className="j-card-corner relative overflow-hidden rounded-[10px] border backdrop-blur-[3px]"
        style={{
          borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
          background: "var(--hud-panel)",
        }}
      >
        {/* Acento izquierdo dorado — firma .card del handoff */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 w-[3px]"
          style={{ background: "var(--gold)" }}
        />
        {services.length === 0 ? (
          <div className="p-6 text-center text-[12px] text-muted-foreground">
            No se detectaron ventanas de uso todavía. Corre{" "}
            <code className="text-foreground/80">bun run aggregate</code> después de iniciar sesión
            en Claude, ChatGPT u OpenRouter.
          </div>
        ) : (
          services.map((s) => <ServiceRow key={s.service} service={s} />)
        )}
      </div>

      <div className="mt-2 flex items-center gap-3 font-mono text-[10px] text-muted-foreground/60">
        <Wallet className="h-3 w-3" />
        Topes y balances leídos de logs locales y del endpoint de OpenRouter. Sin nuevas
        credenciales. Límites ≈ estimados por plan — Claude no los publica.
      </div>
    </section>
  );
}

function ServiceRow({ service }: { service: ServiceUsage }) {
  const Icon = service.authIcon;
  // La ventana más presionada manda el % grande del headline.
  const primary = [...service.windows].sort((a, b) => b.pct - a.pct)[0];

  return (
    <div
      className="relative grid grid-cols-1 gap-5 border-t p-5 transition-colors first:border-t-0 hover:bg-white/[0.015] md:grid-cols-[240px_1fr]"
      style={{
        borderColor: "var(--line)",
        backgroundImage: `radial-gradient(120% 60% at 0% 50%, ${service.brand}10, transparent 55%)`,
      }}
    >
      {/* IZQ — identidad + % headline (eco "VENTANA 5H · 59%" del prototipo,
          pero con el % REAL; "—" si la ventana no está medida) */}
      <div className="flex items-center gap-4">
        <div
          className="font-display text-2xl font-bold tabular-nums"
          style={{ color: "var(--gold)" }}
          title={primary.unmeasured ? "uso no medido aún" : primary.label}
        >
          {primary.unmeasured ? "—" : `${Math.max(0, Math.min(100, primary.pct))}%`}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <div
              className="grid h-7 w-7 shrink-0 place-items-center rounded-[6px]"
              style={{
                background: `${service.brand}1a`,
                boxShadow: `inset 0 0 0 1px ${service.brand}55`,
              }}
            >
              {(() => {
                const localLogos: Record<string, string> = {
                  anthropic: claudeLogoPng,
                  openai: openaiLogoPng,
                  openrouter: openrouterLogoPng,
                };
                const src =
                  localLogos[service.slug] ?? `https://cdn.simpleicons.org/${service.slug}/FFFFFF`;
                return (
                  <img
                    src={src}
                    alt={service.service}
                    className="h-3.5 w-3.5 object-contain"
                    loading="lazy"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = "none";
                    }}
                  />
                );
              })()}
            </div>
            <div className="truncate text-sm font-semibold tracking-tight">{service.service}</div>
          </div>
          <div className="mt-1.5 truncate font-mono text-[10px] text-muted-foreground">
            {service.plan}
          </div>
          <div
            className="mt-2 inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px] tracking-[0.14em] text-muted-foreground/80 uppercase"
            style={{ borderColor: "var(--line)" }}
          >
            <Icon className="h-2.5 w-2.5" />
            {service.authBadge}
          </div>
        </div>
      </div>

      {/* DER — barras por ventana */}
      <div className="flex flex-col justify-center gap-3">
        {service.windows.map((w) => (
          <WindowBar key={w.label} window={w} />
        ))}
      </div>
    </div>
  );
}

function WindowBar({ window: w }: { window: UsageWindow }) {
  if (w.unmeasured) {
    return (
      <div className="flex items-baseline gap-2">
        <span className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
          {w.label}
        </span>
        <span className="text-[11px] text-muted-foreground/70">uso no medido aún</span>
      </div>
    );
  }
  const pct = Math.max(0, Math.min(100, w.pct));
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
            {w.label}
          </span>
          <span className="font-mono text-[11px] font-semibold tracking-tight tabular-nums">
            {fmt(w.used, w.unit)}
            <span className="font-normal text-muted-foreground/70">
              {" / "}
              {fmt(w.cap, w.unit)}
            </span>
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className="inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-muted-foreground">
            <Clock className="h-2.5 w-2.5" style={{ color: "var(--muted-foreground)" }} />
            {w.resetIn}
          </span>
          <span className="w-10 text-right font-display text-[12px] font-bold tabular-nums text-gold">
            {w.pct}%
          </span>
        </div>
      </div>
      <HudBar pct={pct} label={`${w.label} — ${pct}% usado`} />
    </div>
  );
}
