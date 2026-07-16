/*
 * DreamSourcesStrip — "qué sabe realmente el Sueño": las 6 fuentes de datos
 * que la skill /dream lee, cada una con su conteo REAL del live-data o "—".
 * Colapsable; el header resume "N de 6 fuentes en vivo" (conteo real, nunca
 * inventado). Portado del strip v1 del home, re-vestido a JARVIS.
 */
import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Brain, Plug, Sparkles, SquareTerminal, Workflow, Zap } from "lucide-react";
import { J } from "@/components/jarvis/palette";

export interface DreamSource {
  name: string;
  live: boolean;
  detail: string;
  /** Color de marca — halo/tinte del tile (identidad de producto). */
  accent: string;
  Icon: LucideIcon;
}

/* Construye los 6 tiles desde el live-data global. Cada detail lleva SOLO
   conteos reales; sin data la fuente se declara apagada, no se decora. */
export function buildDreamSources(ld: any): DreamSource[] {
  /* Conteo de proyectos: summary.projectsTracked es el TOTAL real del
     aggregator (mismo número que el ticker "N proyectos bajo vigilancia").
     recentProjects.length es solo el top-10 de recencia — se usa de fallback
     rotulado honesto ("recientes"), jamás como total ni con una "ventana 7d"
     que el aggregator no aplica. */
  const projectsTracked = Number(ld?.summary?.projectsTracked) || 0;
  const recentCount = Array.isArray(ld?.recentProjects) ? ld.recentProjects.length : 0;
  const projectCount = projectsTracked > 0 ? projectsTracked : recentCount;
  const memFiles = Number(ld?.memory?.stats?.totalFiles) || 0;
  const memWorkspaces = Number(ld?.memory?.stats?.totalWorkspaces) || 0;
  const skillCount = Array.isArray(ld?.skills?.active) ? ld.skills.active.length : 0;
  const integrationCount = Array.isArray(ld?.integrations) ? ld.integrations.length : 0;
  const automationCount = Array.isArray(ld?.automations) ? ld.automations.length : 0;
  const hermesPresent = !!ld?.hermes?.installed;

  return [
    {
      name: "Claude Code",
      live: projectCount > 0,
      detail:
        projectsTracked > 0
          ? `${projectsTracked} proyecto${projectsTracked === 1 ? "" : "s"}`
          : recentCount > 0
            ? `${recentCount} reciente${recentCount === 1 ? "" : "s"}`
            : "sin actividad reciente",
      accent: "#FF7A3D",
      Icon: SquareTerminal,
    },
    {
      name: "Archivos de memoria",
      live: memFiles > 0,
      detail:
        memFiles > 0
          ? `${memFiles} archivos · ${memWorkspaces} workspaces`
          : "sin archivos de memoria",
      accent: J.pink,
      Icon: Brain,
    },
    {
      name: "Uso de skills",
      live: skillCount > 0,
      detail:
        skillCount > 0
          ? `${skillCount} skill${skillCount === 1 ? "" : "s"} activa${skillCount === 1 ? "" : "s"}`
          : "ninguna skill usada",
      accent: J.blue,
      Icon: Sparkles,
    },
    {
      name: "Integraciones",
      live: integrationCount > 0,
      detail:
        integrationCount > 0
          ? `${integrationCount} conectada${integrationCount === 1 ? "" : "s"}`
          : "nada conectado",
      accent: J.green,
      Icon: Plug,
    },
    {
      name: "Automatizaciones",
      live: automationCount > 0,
      detail:
        automationCount > 0
          ? `${automationCount} tarea${automationCount === 1 ? "" : "s"} programada${automationCount === 1 ? "" : "s"}`
          : "sin automatizaciones",
      accent: J.violet,
      Icon: Workflow,
    },
    {
      name: "Hermes Agent",
      live: hermesPresent,
      detail: hermesPresent
        ? `${Number(ld?.hermes?.sessionCount) || 0} sesiones · ${Number(ld?.hermes?.personaCount) || 0} personas`
        : "no instalado",
      accent: "#FFD21E",
      Icon: Zap,
    },
  ];
}

export function DreamSourcesStrip({ sources }: { sources: DreamSource[] }) {
  const [expanded, setExpanded] = useState(false);
  const liveCount = sources.filter((s) => s.live).length;

  return (
    <div className="relative z-[2] border-t" style={{ borderColor: "var(--line)" }}>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 px-5 py-2.5 transition-colors hover:bg-white/5"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="font-mono text-[9px] uppercase tracking-[0.28em] text-muted-foreground">
            Fuentes
          </span>
          <span className="truncate font-mono text-[10px] tracking-wider text-gold">
            {liveCount} de {sources.length} fuentes en vivo
          </span>
        </span>
        <span
          aria-hidden
          className="inline-block text-xs text-muted-foreground transition-transform duration-200"
          style={{ transform: expanded ? "rotate(90deg)" : "rotate(0deg)" }}
        >
          ❯
        </span>
      </button>
      {expanded && (
        <div
          className="j-scroll grid max-h-44 grid-cols-1 gap-2 overflow-y-auto border-t px-5 py-3 sm:grid-cols-2"
          style={{ borderColor: "var(--line)" }}
        >
          {sources.map((s) => (
            <DreamSourceTile key={s.name} source={s} />
          ))}
        </div>
      )}
    </div>
  );
}

function DreamSourceTile({ source }: { source: DreamSource }) {
  const { live, accent, Icon } = source;
  return (
    <div
      className="flex items-center gap-2.5 rounded-lg border px-2.5 py-2"
      style={{
        borderColor: live ? `${accent}44` : "var(--line)",
        background: "var(--hud-panel)",
      }}
    >
      <span
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md"
        style={{
          background: live
            ? `linear-gradient(135deg, ${accent}22, ${accent}06)`
            : "rgba(255,255,255,0.04)",
          border: `1px solid ${live ? `${accent}55` : "rgba(255,255,255,0.08)"}`,
        }}
      >
        <Icon
          className="h-3.5 w-3.5"
          style={{
            color: live ? accent : "var(--muted-foreground)",
            filter: live ? `drop-shadow(0 0 4px ${accent}88)` : "none",
          }}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11.5px] font-medium text-foreground">
          {source.name}
        </span>
        <span className="mt-0.5 block truncate font-mono text-[9.5px] text-muted-foreground">
          {source.detail}
        </span>
      </span>
      <span
        className="shrink-0 rounded border px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.2em]"
        style={
          live
            ? { color: "var(--ok)", borderColor: "color-mix(in oklab, var(--ok) 40%, transparent)" }
            : { color: "var(--muted-foreground)", borderColor: "var(--line)" }
        }
      >
        {live ? "en vivo" : "—"}
      </span>
    </div>
  );
}
