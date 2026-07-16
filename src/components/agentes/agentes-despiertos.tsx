/*
 * AgentesDespiertos — "qué está despierto AHORITA en tu stack".
 * Portado del home v1 (AgentesDespiertosCard) con la estética JARVIS.
 *
 * Contrato de honestidad (mapa-index-home §16):
 *  - TERCER ESTADO "detectando…" mientras el primer fetch no resolvió —
 *    nunca afirmar "no instalado" antes de tener la respuesta real.
 *  - Claude Code: pulso SOLO si la última actividad fue < 60min; si no,
 *    "inactivo · hace X" estático o "sin sesiones aún".
 *  - Codex: cascada de 3 señales con 3 details distintos.
 *  - Dot verde SOLO cuando la señal es real y positiva.
 *  - Colores de agente = identidad de producto (CLAUDE.md), no se tocan.
 */
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useLiveData } from "@/lib/use-live-data";
import { SectionHead, agoFromMs, translateAgo } from "./util";

interface AgentRow {
  id: string;
  name: string;
  abbr: string;
  online: boolean;
  detail: string | null;
  model: string | null;
  href?: string;
  color: string;
}

export function AgentesDespiertos() {
  const [hermes, setHermes] = useState<any>(null);
  const [openclaw, setOpenclaw] = useState<any>(null);
  const live = useLiveData();

  useEffect(() => {
    let alive = true;
    async function poll() {
      try {
        const [h, o] = await Promise.all([
          fetch("/__hermes_status")
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          fetch("/__openclaw_status")
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]);
        if (!alive) return;
        setHermes(h);
        setOpenclaw(o);
      } catch {
        /* quedan en null → "detectando…" */
      }
    }
    void poll();
    const id = setInterval(poll, 5000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const rows: AgentRow[] = [];

  // Hermes — null = el primer fetch aún no resolvió: "detectando…".
  if (hermes === null) {
    rows.push({
      id: "hermes",
      name: "Hermes",
      abbr: "H",
      online: false,
      detail: "detectando…",
      model: null,
      href: "/agents/hermes",
      color: "#FFD21E",
    });
  } else if (hermes?.installed) {
    rows.push({
      id: "hermes",
      name: "Hermes",
      abbr: "H",
      online: !hermes.needsSetup,
      detail: hermes.needsSetup ? "requiere configuración" : "Gateway en línea",
      model: hermes.defaultModel ?? null,
      href: "/agents/hermes",
      color: "#FFD21E",
    });
  } else {
    rows.push({
      id: "hermes",
      name: "Hermes",
      abbr: "H",
      online: false,
      detail: "no instalado",
      model: null,
      href: "/agents/hermes",
      color: "#FFD21E",
    });
  }

  // OpenClaw — mismo tercer estado que Hermes mientras no hay respuesta.
  if (openclaw === null) {
    rows.push({
      id: "openclaw",
      name: "OpenClaw",
      abbr: "OC",
      online: false,
      detail: "detectando…",
      model: null,
      href: "/agents/openclaw",
      color: "#EF4444",
    });
  } else if (openclaw?.installed) {
    rows.push({
      id: "openclaw",
      name: "OpenClaw",
      abbr: "OC",
      online: openclaw.gatewayUp === true,
      detail: openclaw.gatewayUp ? "Gateway en línea" : "Gateway apagado",
      model: openclaw.activeModel ?? null,
      href: "/agents/openclaw",
      color: "#EF4444",
    });
  } else {
    rows.push({
      id: "openclaw",
      name: "OpenClaw",
      abbr: "OC",
      online: false,
      detail: "no instalado",
      model: null,
      href: "/agents/openclaw",
      color: "#EF4444",
    });
  }

  // live-data aún cargando → Claude Code y Codex tampoco tienen su señal
  // real todavía; mismo tercer estado que Hermes/OpenClaw (nunca "sin
  // sesiones aún"/"no instalado" durante la carga).
  const liveLoading = live?.__loading === true;

  // Claude Code — si el proyecto más reciente tiene actividad < 60min, la
  // sesión está viva; más viejo = dot estático (deja de afirmar presencia).
  const recentProjects = live?.recentProjects;
  const topProject =
    Array.isArray(recentProjects) && recentProjects.length > 0 ? recentProjects[0] : null;
  const claudeCodeActiveMs = Number(topProject?.lastActiveMs);
  const claudeCodeActive =
    Number.isFinite(claudeCodeActiveMs) &&
    claudeCodeActiveMs > 0 &&
    Date.now() - claudeCodeActiveMs < 60 * 60 * 1000;
  const claudeCodeDetected = !!topProject;
  // "hace X" desde el timestamp real, NO desde lastActiveAgo: ese string lo
  // congela el aggregator al escanear y envejece mal (decía "hace 0m" con un
  // escaneo de 10h — frescura falsa). Fallback al string solo sin epoch.
  const claudeCodeAgo =
    Number.isFinite(claudeCodeActiveMs) && claudeCodeActiveMs > 0
      ? agoFromMs(claudeCodeActiveMs)
      : translateAgo(topProject?.lastActiveAgo);
  rows.push({
    id: "claude-code",
    name: "Claude Code",
    abbr: "CC",
    online: !liveLoading && claudeCodeActive,
    detail: liveLoading
      ? "detectando…"
      : claudeCodeDetected
        ? claudeCodeActive
          ? "sesión activa"
          : `inactivo · ${claudeCodeAgo}`
        : "sin sesiones aún",
    model: null,
    color: "#FF7A3D",
  });

  // Codex (OpenAI CLI) — cascada de 3 señales, cada una con su detail:
  //  (1) detection.apps.codex.detected (`which codex` / ~/.codex/auth.json)
  //  (2) OpenClaw activeModel empieza con "openai-codex" → "vía OpenClaw"
  //  (3) subscriptions.codex.present → "suscripción activa"
  const codexDetected = live?.detection?.apps?.codex?.detected === true;
  const codexViaOpenclaw =
    typeof openclaw?.activeModel === "string" && /^openai-codex/i.test(openclaw.activeModel);
  const codexSubActive = live?.subscriptions?.codex?.present === true;
  const codexAvailable = codexDetected || codexViaOpenclaw || codexSubActive;
  rows.push({
    id: "codex",
    name: "Codex",
    abbr: "CX",
    online: !liveLoading && codexAvailable,
    detail: liveLoading
      ? "detectando…"
      : codexAvailable
        ? codexViaOpenclaw
          ? "vía OpenClaw"
          : codexDetected
            ? "configurado"
            : "suscripción activa"
        : "no instalado",
    model: codexViaOpenclaw ? (openclaw?.activeModel ?? null) : null,
    color: "#10D49C",
  });

  return (
    <section>
      <SectionHead
        eyebrow="tu imperio agéntico"
        title="Quién está despierto ahora"
        right={
          <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground/60">
            Refresca cada 5s
          </span>
        }
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {rows.map((r) => (
          <AgenteTile key={r.id} agent={r} />
        ))}
      </div>
    </section>
  );
}

function AgenteTile({ agent }: { agent: AgentRow }) {
  const inner = (
    <div
      className={`j-card-corner group relative h-full overflow-hidden rounded-[10px] border p-3.5 backdrop-blur-[3px] transition-[transform,border-color,box-shadow] duration-200 ${
        agent.online ? "hover:-translate-y-0.5" : "opacity-70"
      }`}
      style={{
        background: "var(--hud-panel)",
        borderColor: agent.online
          ? `${agent.color}55`
          : "color-mix(in oklab, var(--gold) 16%, transparent)",
      }}
    >
      {/* Barra de acento con el color de marca del agente */}
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ background: agent.color }}
      />
      {/* Halo de marca SOLO cuando está online de verdad */}
      {agent.online && (
        <div
          aria-hidden
          className="pointer-events-none absolute -top-10 -right-10 h-24 w-24 rounded-full opacity-25 blur-3xl transition-opacity group-hover:opacity-50"
          style={{ background: agent.color }}
        />
      )}
      <div className="relative mb-2 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden
            className="flex h-6 w-6 items-center justify-center rounded-[5px] border font-display text-[10px]"
            style={{ borderColor: "var(--line)", color: agent.color }}
          >
            {agent.abbr}
          </span>
          <span className="text-[13px] font-semibold tracking-tight">{agent.name}</span>
        </div>
        <span
          className={`mt-1 h-2 w-2 shrink-0 rounded-full ${agent.online ? "status-dot-online" : ""}`}
          style={{ background: agent.online ? "var(--ok)" : "rgba(255,255,255,0.18)" }}
        />
      </div>
      <div className="relative mb-2 font-mono text-[10.5px] tracking-wider text-muted-foreground">
        {agent.detail}
      </div>
      {agent.model && (
        <div
          className="relative inline-block max-w-full truncate rounded px-1.5 py-0.5 font-mono text-[10px] tracking-wider uppercase"
          style={{ background: `${agent.color}1c`, color: agent.color }}
          title={agent.model}
        >
          {agent.model}
        </div>
      )}
    </div>
  );

  if (agent.href) {
    return (
      <Link to={agent.href} className="block">
        {inner}
      </Link>
    );
  }
  return inner;
}
