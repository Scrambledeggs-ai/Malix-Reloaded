/*
 * Capa OpenClaw — restyle JARVIS v2 (Wave 2).
 *
 * Contrato completo en docs-dev/v2-jarvis/mapa-openclaw.md. Lo que NO se toca:
 *  - Cascada de 4 estados: (isLoading && !status) → Loading; !installed →
 *    Install (también fallback si el fetch falla); !gatewayUp → GatewayDown;
 *    else → Active. El orden importa.
 *  - Polling 5s + staleTime 0 + refetchOnWindowFocus: la página cambia de
 *    estado sola cuando instalas / levantas el gateway.
 *  - Chat token-first (/__token → X-Claude-OS-Token) + parsing multi-shape
 *    con fallback honesto — nunca inventa una respuesta.
 *  - Gates de honestidad: modelo '—' si null, versión solo si existe,
 *    badges de audit solo con taskAudit real (errores gana sobre avisos).
 *  - El conteo de canales llega ya filtrado del server (sin sub-líneas
 *    indentadas '-'/'·', sin ANSI) — acá NO se recuenta nada.
 */
import { createFileRoute } from "@tanstack/react-router";
import {
  ExternalLink,
  Send,
  AlertTriangle,
  Activity,
  MessageSquare,
  Bot,
  Radio,
  Loader2,
  Clock,
} from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import openclawLogo from "@/assets/openclaw.webp";
import { ContentPage } from "@/components/jarvis/stage";
import { HudTag, HudCmd, StageCorners } from "@/components/jarvis/hud";

export const Route = createFileRoute("/agents/openclaw")({
  head: () => ({
    meta: [
      { title: "OpenClaw — Motor Agéntico" },
      {
        name: "description",
        content: "OpenClaw — asistente de coding autónomo, integrado en Motor Agéntico.",
      },
    ],
  }),
  component: OpenClawPage,
});

/* Rojo OpenClaw — decisión de marca (CLAUDE.md #EF4444). Declarado a nivel
   módulo ANTES de todo uso (regla code-split de TanStack Router). */
const TONE = "#EF4444";
const TONE_DARK = "#b91c1c";
const AMBER = "#fbbf24";

interface OpenClawStatus {
  installed: boolean;
  binPath: string | null;
  version: string | null;
  configured: boolean;
  gatewayUp: boolean;
  gatewayUrl: string | null;
  dashboardUrl: string | null;
  activeModel: string | null;
  sessionCount: number;
  memoryFiles: number;
  taskAudit: { total: number; warnings: number; errors: number } | null;
  agents: number;
  channels: number;
}

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  ts: number;
}

/* Shape normalizado de /__crons_aggregate (vite.config.ts). Acá solo nos
   interesan los jobs con source === "openclaw". */
interface CronJob {
  id: string;
  name: string;
  source: string;
  cadence: string;
  enabled: boolean;
  nextRunAtMs: number | null;
  lastRunAtMs: number | null;
  summary: string | null;
}

/* Traduce una expresión cron de 5 campos a cadencia legible en español.
   Si el patrón no es de los comunes devuelve null y el caller muestra la
   expresión cruda tal cual (honesto — no adivinamos la cadencia). */
function cronToEs(expr: string): string | null {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const [min, hour, dom, mon, dow] = parts;
  const pad = (n: string) => n.padStart(2, "0");
  const everyMin = /^\*\/(\d+)$/.exec(min);
  if (everyMin && hour === "*" && dom === "*" && mon === "*" && dow === "*") {
    return `cada ${everyMin[1]} min`;
  }
  const everyHour = /^\*\/(\d+)$/.exec(hour);
  if (/^\d+$/.test(min) && everyHour && dom === "*" && mon === "*" && dow === "*") {
    return `cada ${everyHour[1]} h`;
  }
  if (/^\d+$/.test(min) && hour === "*" && dom === "*" && mon === "*" && dow === "*") {
    return `cada hora · :${pad(min)}`;
  }
  if (/^\d+$/.test(min) && /^\d+$/.test(hour)) {
    const hhmm = `${pad(hour)}:${pad(min)}`;
    if (dom === "*" && mon === "*" && dow === "*") return `Diario · ${hhmm}`;
    if (dom === "*" && mon === "*" && /^\d+$/.test(dow)) {
      // 0 y 7 son domingo en cron clásico
      const dias = [
        "domingo",
        "lunes",
        "martes",
        "miércoles",
        "jueves",
        "viernes",
        "sábado",
        "domingo",
      ];
      const dia = dias[Number(dow)];
      if (dia) return `Semanal · ${dia} ${hhmm}`;
    }
    if (/^\d+$/.test(dom) && mon === "*" && dow === "*") {
      return `Mensual · día ${dom} ${hhmm}`;
    }
  }
  return null;
}

/* Relativo en español desde un timestamp real (ms). Solo se llama con data
   ya cargada post-mount, así que Date.now() acá no rompe SSR. */
function relTimeEs(tsMs: number, now: number): string {
  const delta = tsMs - now;
  const mins = Math.round(Math.abs(delta) / 60_000);
  if (mins < 1) return "ahora";
  const txt =
    mins < 60
      ? `${mins} min`
      : mins < 48 * 60
        ? `${Math.round(mins / 60)} h`
        : `${Math.round(mins / 1440)} d`;
  return delta >= 0 ? `en ${txt}` : `hace ${txt}`;
}

function useOpenClawStatus() {
  return useQuery<OpenClawStatus>({
    queryKey: ["openclaw-status"],
    queryFn: async () => {
      const res = await fetch("/__openclaw_status");
      if (!res.ok) throw new Error(`status ${res.status}`);
      return res.json();
    },
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: 5000,
  });
}

/* Panel HUD con acento rojo OpenClaw — variante local de <HudCard> porque
   las primitivas solo traen acentos de la paleta base y acá el acento es
   identidad de marca del agente. */
function ClawPanel({
  children,
  className = "",
  style,
  accent = TONE,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  accent?: string;
}) {
  return (
    <div
      className={`j-card-corner relative overflow-hidden rounded-[10px] border backdrop-blur-[3px] ${className}`}
      style={{
        background: "var(--hud-panel)",
        borderColor: `color-mix(in oklab, ${accent} 24%, transparent)`,
        ...style,
      }}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ background: accent }}
      />
      {children}
    </div>
  );
}

function SectionBand({ children }: { children: ReactNode }) {
  return (
    <div className="section-band">
      <div className="eyebrow">{children}</div>
    </div>
  );
}

function OpenClawPage() {
  const { data: status, isLoading } = useOpenClawStatus();

  return (
    <ContentPage>
      {/* Cascada de estados — el orden es contrato (mapa-openclaw §Riesgos 1).
          Si el fetch falla del todo, status queda undefined y cae en Install. */}
      {isLoading && !status ? (
        <OpenClawLoading />
      ) : !status?.installed ? (
        <OpenClawInstall />
      ) : !status.gatewayUp ? (
        <OpenClawGatewayDown status={status} />
      ) : (
        <OpenClawActive status={status} />
      )}
    </ContentPage>
  );
}

function OpenClawLoading() {
  return (
    <div className="flex items-center gap-3 px-2 py-16 text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" style={{ color: TONE }} />
      <span className="font-mono text-[11px] uppercase tracking-[0.22em]">
        Detectando OpenClaw…
      </span>
    </div>
  );
}

function OpenClawInstall() {
  return (
    <div className="space-y-5">
      <section
        className="relative overflow-hidden rounded-[14px] border"
        style={{ borderColor: `color-mix(in oklab, ${TONE} 28%, transparent)` }}
      >
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 60% at 80% 30%, rgba(239,68,68,0.30) 0%, transparent 55%)," +
              "radial-gradient(ellipse 50% 50% at 0% 100%, rgba(180,30,30,0.20) 0%, transparent 60%)," +
              "linear-gradient(135deg, #1a0606 0%, #070505 100%)",
          }}
        />
        <StageCorners className="m-2" />
        <div className="relative flex flex-col items-center px-6 py-10 text-center md:px-10">
          <img
            src={openclawLogo}
            alt="OpenClaw"
            className="mb-4 h-16 object-contain drop-shadow-[0_0_30px_rgba(239,68,68,0.45)] md:h-20"
          />
          <h1 className="font-display mb-2 text-2xl font-bold tracking-wide text-foreground md:text-3xl">
            Instala OpenClaw.
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-zinc-300 md:text-base">
            Asistente de coding autónomo open-source. Corre el comando abajo en tu terminal para
            instalarlo. Cuando termine, recarga esta página y Motor lo detecta automáticamente.
          </p>
        </div>
      </section>

      <ClawPanel className="px-4 py-4">
        <SectionBand>{"// corre esto en tu terminal"}</SectionBand>
        <HudCmd command="brew install openclaw && openclaw setup" />
        <p className="mt-3 text-xs text-muted-foreground">
          OpenClaw corre un gateway local en{" "}
          <span className="font-mono text-foreground/85">ws://127.0.0.1:18789</span> y un dashboard
          en <span className="font-mono text-foreground/85">http://127.0.0.1:18789/</span>. Cero
          servidor central, cero telemetría.
        </p>
      </ClawPanel>
    </div>
  );
}

function OpenClawGatewayDown({ status }: { status: OpenClawStatus }) {
  return (
    <div className="space-y-5">
      <section
        className="relative overflow-hidden rounded-[14px] border"
        style={{ borderColor: `color-mix(in oklab, ${AMBER} 28%, transparent)` }}
      >
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 60% at 80% 30%, rgba(251,191,36,0.18) 0%, transparent 55%)," +
              "linear-gradient(135deg, #1a1306 0%, #070505 100%)",
          }}
        />
        <StageCorners className="m-2" />
        <div className="relative flex items-start gap-4 px-6 py-10 md:px-10">
          <img src={openclawLogo} alt="OpenClaw" className="h-12 shrink-0 object-contain md:h-14" />
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 inline-flex items-center gap-2">
              <AlertTriangle className="h-3 w-3" style={{ color: AMBER }} />
              <HudTag color={AMBER}>Gateway apagado</HudTag>
            </div>
            <h1 className="font-display mb-2 text-xl font-bold tracking-wide text-foreground md:text-2xl">
              OpenClaw está instalado pero su Gateway no responde.
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-zinc-300">
              {/* 'v?' cuando version es null — honesto, no inventamos versión */}
              Detectamos OpenClaw v{status.version ?? "?"} en{" "}
              <span className="font-mono text-foreground/85">{status.binPath}</span> pero el Gateway
              en <span className="font-mono">ws://127.0.0.1:18789</span> no contesta. Levántalo en
              tu terminal:
            </p>
          </div>
        </div>
      </section>

      <ClawPanel accent={AMBER} className="px-4 py-4">
        <HudCmd command="openclaw gateway" />
        <p className="mt-3 text-xs text-muted-foreground">
          Si quieres que arranque automáticamente al loguearte: corre{" "}
          <span className="font-mono text-foreground/85">openclaw onboard</span> y elige instalar
          como LaunchAgent.
        </p>
      </ClawPanel>
    </div>
  );
}

function OpenClawActive({ status }: { status: OpenClawStatus }) {
  return (
    <div className="space-y-6">
      <OpenClawHero status={status} />
      <div>
        <SectionBand>{"// telemetría del gateway"}</SectionBand>
        <OpenClawStatusBar status={status} />
      </div>
      <div>
        <SectionBand>{"// consola"}</SectionBand>
        <OpenClawChat status={status} />
      </div>
      <OpenClawCrons />
      <div>
        <SectionBand>{"// acceso directo"}</SectionBand>
        <OpenClawDashboardLink status={status} />
      </div>
    </div>
  );
}

function OpenClawHero({ status }: { status: OpenClawStatus }) {
  return (
    <section
      className="relative overflow-hidden rounded-[14px] border"
      style={{ borderColor: `color-mix(in oklab, ${TONE} 28%, transparent)` }}
    >
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 60% at 80% 30%, rgba(239,68,68,0.26) 0%, transparent 55%)," +
            "radial-gradient(ellipse 50% 50% at 0% 100%, rgba(180,30,30,0.18) 0%, transparent 60%)," +
            "linear-gradient(135deg, #1a0606 0%, #070505 100%)",
        }}
      />
      <StageCorners className="m-2" />
      {/* En <sm el wordmark ancho aplastaba la columna de texto y el h1 se
          recortaba a mitad de palabra (375px) — apilado en columna, el texto
          recupera el ancho completo y hace wrap normal. */}
      <div className="relative flex flex-col items-start gap-4 px-5 py-7 sm:flex-row sm:items-center sm:gap-5 sm:px-6 sm:py-8 md:px-10">
        <img
          src={openclawLogo}
          alt="OpenClaw"
          className="h-10 max-w-full shrink-0 object-contain drop-shadow-[0_0_20px_rgba(239,68,68,0.35)] sm:h-12 md:h-16"
        />
        <div className="w-full min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span
              className="j-pulse inline-block rounded-full"
              style={{
                width: 6,
                height: 6,
                background: "#86efac",
                boxShadow: "0 0 8px rgba(134,239,172,0.7)",
              }}
            />
            <HudTag color="#fca5a5">OpenClaw en línea</HudTag>
            {/* Versión SOLO si el gateway la reportó — cero inventos */}
            {status.version && (
              <span className="font-mono text-[10px] text-muted-foreground/70">
                · v{status.version}
              </span>
            )}
          </div>
          <h1 className="font-display text-xl leading-snug font-bold tracking-wide text-foreground md:text-2xl">
            Tu asistente de coding autónomo está corriendo.
          </h1>
          <div className="mt-1.5 font-mono text-xs break-all text-muted-foreground">
            {status.binPath}
          </div>
        </div>
      </div>
    </section>
  );
}

function OpenClawStatusBar({ status }: { status: OpenClawStatus }) {
  const tiles: {
    label: string;
    value: string;
    sub?: string;
    icon: typeof Bot;
    tone: string;
  }[] = [
    {
      label: "Modelo activo",
      // '—' si el config no trae modelo — gate de honestidad
      value: status.activeModel ?? "—",
      icon: Bot,
      tone: TONE,
    },
    {
      label: "Sesiones",
      value: status.sessionCount.toLocaleString("es"),
      sub: "en disco",
      icon: MessageSquare,
      tone: "#86efac",
    },
    {
      label: "Agentes",
      value: status.agents.toString(),
      sub: "rutas activas",
      icon: Activity,
      tone: "#60a5fa",
    },
    {
      // El server ya excluye las sub-líneas '-'/'·' del summary — recontar
      // acá inflaría el número (trampa documentada del audit v1)
      label: "Canales",
      value: status.channels.toString(),
      sub: "Telegram/Discord/etc",
      icon: Radio,
      tone: AMBER,
    },
  ];
  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {tiles.map((t) => (
        <ClawPanel key={t.label} accent={t.tone} className="px-4 py-3">
          <div
            aria-hidden
            className="absolute -top-6 -right-6 h-16 w-16 rounded-full opacity-20 blur-2xl"
            style={{ background: t.tone }}
          />
          <div className="mb-1.5 inline-flex items-center gap-1.5">
            <t.icon className="h-3 w-3" style={{ color: t.tone }} />
            <HudTag>{t.label}</HudTag>
          </div>
          <div
            className="font-display truncate text-xl font-bold tracking-wide tabular-nums"
            title={t.value}
          >
            {t.value}
          </div>
          {t.sub && (
            <div className="mt-0.5">
              <HudTag className="opacity-70">{t.sub}</HudTag>
            </div>
          )}
        </ClawPanel>
      ))}
    </section>
  );
}

function OpenClawChat({ status }: { status: OpenClawStatus }) {
  // Mensajes en estado local — NO persisten al navegar (comportamiento v1
  // conservado a propósito)
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollerRef.current) {
      scrollerRef.current.scrollTop = scrollerRef.current.scrollHeight;
    }
  }, [messages, sending]);

  async function handleSend() {
    const text = input.trim();
    if (!text || sending) return;
    setError(null);
    setMessages((m) => [...m, { role: "user", text, ts: Date.now() }]);
    setInput("");
    setSending(true);
    try {
      // Token primero: sin X-Claude-OS-Token el server responde 403
      const t = await fetch("/__token");
      const token = t.ok ? (await t.json()).token : null;
      const res = await fetch("/__openclaw_chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "X-Claude-OS-Token": token } : {}),
        },
        body: JSON.stringify({ message: text }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body?.error ?? `error ${res.status}`);
        return;
      }
      const data = await res.json().catch(() => null);
      // `openclaw agent --json` devuelve:
      //   { runId, status, summary, result: { payloads: [{text, mediaUrl}] } }
      // más shapes simples cuando corre embebido — se prueba cada una en
      // orden y el fallback es honesto (nunca inventamos respuesta).
      const payloadText = Array.isArray(data?.result?.payloads)
        ? data.result.payloads
            .map((p: any) => p?.text)
            .filter((t: any) => typeof t === "string" && t.trim().length > 0)
            .join("\n\n")
        : null;
      const reply =
        payloadText ||
        data?.message ||
        data?.reply ||
        data?.text ||
        data?.content ||
        (typeof data === "string" ? data : `(sin respuesta · status=${data?.status ?? "?"})`);
      setMessages((m) => [...m, { role: "assistant", text: String(reply), ts: Date.now() }]);
    } catch (err: any) {
      setError(
        `No pudimos conectar (¿OpenClaw está corriendo?): ${err?.message ?? "fallo de red"}`,
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <ClawPanel>
      <div
        className="flex items-center justify-between border-b px-5 py-3"
        style={{ borderColor: "var(--line)" }}
      >
        <div
          className="font-display text-[12px] font-bold uppercase tracking-[0.15em]"
          style={{ color: TONE }}
        >
          Chat con OpenClaw
        </div>
        <HudTag>{status.activeModel ?? "modelo no configurado"}</HudTag>
      </div>
      <div
        ref={scrollerRef}
        className="j-scroll max-h-[480px] min-h-[280px] space-y-3 overflow-y-auto px-5 py-5"
      >
        {messages.length === 0 && !sending && (
          <div className="py-10 text-center text-sm text-muted-foreground">
            <div className="mb-1 opacity-70">Mándale una tarea a OpenClaw —</div>
            <div className="font-mono text-xs">
              "Audita seguridad en src/auth/" · "Genera tests para checkout.ts" · etc.
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <ChatBubble key={i} msg={m} />
        ))}
        {sending && (
          <div className="flex items-center gap-2 px-2 font-mono text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" style={{ color: TONE }} />
            <span>OpenClaw está pensando…</span>
          </div>
        )}
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <div className="min-w-0">
              <div className="mb-0.5 font-semibold">Falló la llamada al agente</div>
              <div className="font-mono break-all opacity-80">{error}</div>
            </div>
          </div>
        )}
      </div>
      <div className="flex gap-2 border-t px-5 py-3" style={{ borderColor: "var(--line)" }}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
          placeholder="Pregúntale algo a OpenClaw…"
          disabled={sending}
          className="flex-1 rounded-md border bg-transparent px-3 py-2 text-sm focus:outline-none disabled:opacity-50"
          style={{ borderColor: "var(--line)" }}
          onFocus={(e) => {
            e.currentTarget.style.borderColor = `color-mix(in oklab, ${TONE} 55%, transparent)`;
          }}
          onBlur={(e) => {
            e.currentTarget.style.borderColor = "var(--line)";
          }}
        />
        <button
          onClick={() => void handleSend()}
          disabled={!input.trim() || sending}
          className="inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-sm font-semibold text-white transition-all hover:scale-[1.02] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
          style={{
            background: `linear-gradient(135deg, ${TONE}, ${TONE_DARK})`,
            boxShadow: `0 6px 18px -6px ${TONE}`,
          }}
        >
          <Send className="h-3.5 w-3.5" />
          Enviar
        </button>
      </div>
    </ClawPanel>
  );
}

function ChatBubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === "user";
  if (isUser) {
    return (
      <div className="flex justify-end">
        <div
          className="max-w-[80%] rounded-xl px-3.5 py-2 text-sm text-white"
          style={{ background: `linear-gradient(135deg, ${TONE}, ${TONE_DARK})` }}
        >
          {msg.text}
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-start justify-start gap-2">
      <div
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold"
        style={{
          background: `linear-gradient(135deg, ${TONE}, ${TONE_DARK})`,
          color: "white",
        }}
      >
        🦞
      </div>
      <div
        className="max-w-[80%] rounded-xl border px-3.5 py-2 text-sm text-foreground/90"
        style={{
          background: "color-mix(in oklab, var(--foreground) 6%, transparent)",
          borderColor: "var(--line)",
        }}
      >
        {msg.text}
      </div>
    </div>
  );
}

/* Crons propios de OpenClaw, desde /__crons_aggregate (cache server 30s).
   Se muestra la cadencia legible derivada de la expresión cron real; si la
   expresión no calza con un patrón conocido, va la expresión cruda en mono.
   Sin jobs reales la sección entera desaparece — empty honesto, sin relleno. */
function OpenClawCrons() {
  const { data, isLoading } = useQuery<{ count: number; jobs: CronJob[] }>({
    queryKey: ["openclaw-crons"],
    queryFn: async () => {
      const res = await fetch("/__crons_aggregate");
      if (!res.ok) throw new Error(`status ${res.status}`);
      return res.json();
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  // Loading ≠ empty: en cache frío el aggregate tarda ~13s y la sección
  // ausente afirmaba implícitamente "sin crons". Mientras la query está
  // in-flight se muestra "detectando…" (patrón del contrato); el return
  // null queda SOLO para data resuelta sin jobs de OpenClaw.
  if (isLoading && !data) {
    return (
      <div>
        <SectionBand>{"// tareas programadas"}</SectionBand>
        <div className="flex items-center gap-3 px-2 py-4 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" style={{ color: TONE }} />
          <span className="font-mono text-[11px] uppercase tracking-[0.22em]">
            Detectando crons de OpenClaw…
          </span>
        </div>
      </div>
    );
  }

  const jobs = Array.isArray(data?.jobs) ? data.jobs.filter((j) => j?.source === "openclaw") : [];
  if (jobs.length === 0) return null;

  // Data solo existe post-mount (React Query, sin initialData) — Date.now()
  // acá nunca corre en el primer render, así que no desincroniza SSR.
  const now = Date.now();

  return (
    <div>
      <SectionBand>{"// tareas programadas"}</SectionBand>
      <ClawPanel>
        <div
          className="flex items-center justify-between border-b px-5 py-3"
          style={{ borderColor: "var(--line)" }}
        >
          <div
            className="font-display text-[12px] font-bold uppercase tracking-[0.15em]"
            style={{ color: TONE }}
          >
            Crons de OpenClaw
          </div>
          <HudTag>
            {jobs.length} {jobs.length === 1 ? "tarea" : "tareas"}
          </HudTag>
        </div>
        <ul>
          {jobs.map((j) => {
            // cadence del server = "<expr cron>[ · <tz>]" — separamos para
            // traducir la expresión y conservar la tz real
            const [expr = "", tz] = j.cadence.split(" · ");
            const legible = expr && expr !== "—" ? cronToEs(expr) : null;
            return (
              <li
                key={j.id}
                className="border-b px-5 py-3 last:border-b-0"
                style={{ borderColor: "var(--line)" }}
              >
                {/* En <sm nombre y cadencia competían en la misma fila y el
                    truncate dejaba nombres de 1-2px — apilados en dos líneas. */}
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                  <span
                    className="min-w-0 truncate text-sm font-semibold text-foreground"
                    title={j.name}
                  >
                    {j.name}
                  </span>
                  <span
                    className="shrink-0 font-mono text-[11px] tracking-wider text-gold"
                    title={j.cadence !== "—" ? `cron: ${j.cadence}` : undefined}
                  >
                    {legible ?? (expr !== "—" && expr !== "" ? expr : "—")}
                    {legible && tz ? ` · ${tz}` : ""}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {!j.enabled && <HudTag color={AMBER}>pausado</HudTag>}
                  {j.nextRunAtMs && (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                      <Clock className="h-3 w-3" style={{ color: "#86efac" }} />
                      próxima {relTimeEs(j.nextRunAtMs, now)}
                    </span>
                  )}
                  {j.lastRunAtMs && (
                    <span className="font-mono text-[10px] text-muted-foreground/70">
                      última {relTimeEs(j.lastRunAtMs, now)}
                    </span>
                  )}
                </div>
                {j.summary && (
                  <div className="mt-1 truncate font-mono text-[10px] text-muted-foreground/60">
                    {j.summary}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </ClawPanel>
    </div>
  );
}

function OpenClawDashboardLink({ status }: { status: OpenClawStatus }) {
  const url = status.dashboardUrl ?? "http://127.0.0.1:18789/";
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="group block"
      aria-label="Abrir el dashboard de OpenClaw en una pestaña nueva"
    >
      <ClawPanel className="px-5 py-4 transition-[transform,border-color,box-shadow] duration-200 group-hover:-translate-y-0.5 group-hover:shadow-[0_6px_24px_rgba(239,68,68,0.14)]">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <HudTag>Dashboard nativo</HudTag>
            <div className="mt-1 text-sm font-semibold text-foreground">
              Abrir el dashboard de OpenClaw
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">{url}</div>
          </div>
          <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
          {/* Badges de audit: solo con taskAudit REAL del gateway; errores
              gana sobre avisos (mutuamente excluyentes) — contrato v1 */}
          {status.taskAudit && status.taskAudit.errors > 0 && (
            <span className="shrink-0 rounded-full border border-red-500/30 bg-red-500/15 px-2 py-0.5 font-mono text-[10px] tracking-wider text-red-400 uppercase">
              {status.taskAudit.errors} error{status.taskAudit.errors === 1 ? "" : "es"}
            </span>
          )}
          {status.taskAudit && status.taskAudit.warnings > 0 && status.taskAudit.errors === 0 && (
            <span className="shrink-0 rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] tracking-wider text-amber-400 uppercase">
              {status.taskAudit.warnings} aviso{status.taskAudit.warnings === 1 ? "" : "s"}
            </span>
          )}
        </div>
      </ClawPanel>
    </a>
  );
}
