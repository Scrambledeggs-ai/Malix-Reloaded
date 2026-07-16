/*
 * CanalesConectados — dónde tus asistentes pueden recibir mensajes.
 * Combina Hermes connections + OpenClaw channelSummary. Para el operador
 * no-técnico es la prueba "puedo hablarle a mi agente desde mi teléfono".
 *
 * Contrato (mapa-index-home §17):
 *  - return null si AMBOS endpoints son null (loading/fallo) — la sección
 *    desaparece entera, no muestra esqueleto falso.
 *  - Parseo de channelSummary EXACTO del v1: nombre antes de ':', se saltan
 *    las líneas de detalle indentadas que arrancan con '-' o '·'.
 *  - Merge por nombre lowercase; chips de agente por canal.
 */
import { useEffect, useState } from "react";
import { EmptyCard, SectionHead } from "./util";

interface CanalEntry {
  channel: string;
  agents: { name: string; color: string }[];
}

export function CanalesConectados() {
  const [hermesConns, setHermesConns] = useState<any>(null);
  const [openclawStatus, setOpenclawStatus] = useState<any>(null);

  useEffect(() => {
    let alive = true;
    async function poll() {
      try {
        const [h, o] = await Promise.all([
          fetch("/__hermes_connections")
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          fetch("/__openclaw_status")
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]);
        if (!alive) return;
        setHermesConns(h);
        setOpenclawStatus(o);
      } catch {
        /* ignorar — quedan en null */
      }
    }
    void poll();
    const id = setInterval(poll, 15_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  // Agregar canales por nombre (Telegram, Email, etc.)
  const channelMap = new Map<string, CanalEntry>();
  function add(channel: string, agent: { name: string; color: string }) {
    const key = channel.toLowerCase();
    if (!channelMap.has(key)) {
      channelMap.set(key, { channel, agents: [] });
    }
    channelMap.get(key)!.agents.push(agent);
  }

  // Hermes connections → channels/gateways
  const hermesConnections = Array.isArray(hermesConns?.connections) ? hermesConns.connections : [];
  for (const c of hermesConnections) {
    if (c?.kind === "channel" || c?.kind === "gateway") {
      const label = String(c.name ?? "").trim();
      if (!label) continue;
      add(label, { name: "Hermes", color: "#FFD21E" });
    }
  }

  // OpenClaw channelSummary — strings tipo "Telegram: configured" + detalles
  if (Array.isArray(openclawStatus?.channelSummary)) {
    for (const raw of openclawStatus.channelSummary) {
      const line = String(raw ?? "").trim();
      // Saltar las líneas de detalle indentadas ("- …" / "· …")
      if (line.startsWith("-") || line.startsWith("·")) continue;
      // Formato "Telegram: configured" — el nombre va antes de los dos puntos
      const m = line.match(/^([A-Za-z][\w\s]*?):/);
      const name = m?.[1]?.trim();
      if (!name) continue;
      add(name, { name: "OpenClaw", color: "#EF4444" });
    }
  }

  const channels = Array.from(channelMap.values());

  if (!hermesConns && !openclawStatus) {
    // Ambos endpoints fallaron o siguen cargando — no renderizar nada.
    return null;
  }

  return (
    <section>
      <SectionHead
        eyebrow="canales conectados"
        title="Dónde tus asistentes te escuchan"
        description="Puedes invocar a tus asistentes desde estos canales sin abrir tu Mac — Telegram, iMessage, email, etc. Hermes y OpenClaw escuchan en paralelo donde los hayas conectado."
      />
      {channels.length === 0 ? (
        <EmptyCard>
          Aún no detectamos canales conectados. Conecta Telegram, iMessage o email a Hermes/OpenClaw
          y vuelve a esta página.
        </EmptyCard>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {channels.map((c) => (
            <CanalTile key={c.channel} entry={c} />
          ))}
        </div>
      )}
    </section>
  );
}

function CanalTile({ entry }: { entry: CanalEntry }) {
  return (
    <div
      className="j-card-corner relative overflow-hidden rounded-[10px] border p-3.5 backdrop-blur-[3px] transition-colors hover:border-gold"
      style={{
        background: "var(--hud-panel)",
        borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
      }}
    >
      <div className="mb-2 font-mono text-[9px] uppercase tracking-[0.22em] text-muted-foreground">
        {entry.channel}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {entry.agents.map((a) => (
          <span
            key={a.name}
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px]"
            style={{ borderColor: `${a.color}55`, background: `${a.color}1c`, color: a.color }}
          >
            <span
              aria-hidden
              className="h-1.5 w-1.5 rounded-full"
              style={{ background: a.color, boxShadow: `0 0 6px ${a.color}` }}
            />
            {a.name}
          </span>
        ))}
      </div>
    </div>
  );
}
