/*
 * LayerRail — riel izquierdo de capas del shell JARVIS (handoff .rail).
 * Es la navegación primaria del Motor: las 5 capas insignia arriba
 * (glifos del prototipo), las vistas de trabajo abajo, Ajustes al pie.
 *
 * Desktop: columna fija de 88px bajo el topbar. Mobile: RailNavList se
 * monta dentro del drawer Radix del shell (lista vertical con labels).
 */
import { Link, useRouterState } from "@tanstack/react-router";
import { Activity, FolderGit2, HelpCircle, Settings as SettingsIcon, ShieldCheck, Sparkles } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import hermesIcon from "@/assets/logos/hermes-nous-icon.jpeg";
import openclawIcon from "@/assets/logos/openclaw-icon.jpeg";

type RailItem = {
  to: string;
  label: string;
  glyph?: string;
  icon?: ReactNode;
  exact?: boolean;
};

/* Las 5 capas del prototipo, mismos glifos y orden. */
export const PRIMARY_LAYERS: RailItem[] = [
  { to: "/", label: "Vista", glyph: "◎", exact: true },
  { to: "/costo", label: "Costo", glyph: "$" },
  { to: "/memory", label: "Memoria", glyph: "✦" },
  { to: "/dream", label: "Sueño", glyph: "☾" },
  { to: "/agents", label: "Agentes", glyph: "⌬" },
];

export const SECONDARY_VIEWS: RailItem[] = [
  { to: "/skills", label: "Skills", icon: <Sparkles className="h-4 w-4" /> },
  { to: "/activity", label: "Actividad", icon: <Activity className="h-4 w-4" /> },
  { to: "/workspaces", label: "Proyectos", icon: <FolderGit2 className="h-4 w-4" /> },
  { to: "/guardian", label: "Guardián", icon: <ShieldCheck className="h-4 w-4" /> },
  { to: "/help", label: "Ayuda", icon: <HelpCircle className="h-4 w-4" /> },
];

export const SETTINGS_ITEM: RailItem = {
  to: "/settings",
  label: "Ajustes",
  icon: <SettingsIcon className="h-4 w-4" />,
};

/* Accesos directos a los asistentes — mapa-shell §10 NO ROMPER:
   los 2 accesos viven en el shell con sus tonos de marca.
   `logo` son las mascotas oficiales de cada asistente (Nous girl / bicho rojo);
   `shortLabel` es el nombre corto que se muestra bajo la mascota. */
type AgentShortcut = {
  to: string;
  label: string;
  shortLabel: string;
  logo: string;
  tone: string;
};

export const AGENT_SHORTCUTS: AgentShortcut[] = [
  {
    to: "/agents/hermes",
    label: "Hermes Agent",
    shortLabel: "Hermes",
    logo: hermesIcon,
    tone: "#FFD21E",
  },
  {
    to: "/agents/openclaw",
    label: "OpenClaw",
    shortLabel: "OpenClaw",
    logo: openclawIcon,
    tone: "#EF4444",
  },
];

export function isRailItemActive(pathname: string, item: RailItem): boolean {
  if (item.exact) return pathname === item.to;
  if (pathname === item.to) return true;
  if (!pathname.startsWith(item.to + "/")) return false;
  // Un solo aria-current="page" por estado: la capa padre (/agents) cede el
  // activo cuando la subruta tiene su propio shortcut en el riel (Hermes /
  // OpenClaw) — si no, riel con doble "página actual" para lectores de pantalla.
  return !AGENT_SHORTCUTS.some(
    (s) => s.to !== item.to && (pathname === s.to || pathname.startsWith(s.to + "/")),
  );
}

function LayerButton({
  item,
  active,
  compact,
}: {
  item: RailItem;
  active: boolean;
  compact?: boolean;
}) {
  return (
    <Link
      to={item.to}
      aria-current={active ? "page" : undefined}
      aria-label={compact ? item.label : undefined}
      className={`flex shrink-0 flex-col items-center justify-center gap-1 rounded-[10px] border font-sans text-[10px] font-semibold tracking-wider uppercase transition-all duration-200 ${
        compact ? "h-11 w-11" : "h-[62px] w-[62px]"
      } ${
        active
          ? "text-gold shadow-[0_0_18px_rgba(245,179,1,0.25)]"
          : "text-muted-foreground hover:text-foreground"
      }`}
      style={{
        borderColor: active ? "var(--gold)" : "var(--line)",
        background: active
          ? "color-mix(in oklab, var(--gold) 8%, transparent)"
          : "color-mix(in oklab, var(--card) 40%, transparent)",
      }}
      title={item.label}
    >
      {item.glyph ? (
        <span aria-hidden className={compact ? "text-base leading-none" : "text-xl leading-none"}>
          {item.glyph}
        </span>
      ) : (
        item.icon
      )}
      {!compact ? item.label : null}
    </Link>
  );
}

/* Botón de asistente al MISMO formato que las capas (62px): mascota
   cuadrada arriba + label uppercase abajo, halo del tono de marca. */
function AgentButton({ agent, active }: { agent: AgentShortcut; active: boolean }) {
  return (
    <Link
      to={agent.to}
      aria-current={active ? "page" : undefined}
      aria-label={agent.label}
      title={agent.label}
      className="flex h-[62px] w-[62px] shrink-0 flex-col items-center justify-center gap-1 rounded-[10px] border font-sans text-[10px] font-semibold tracking-wider uppercase transition-all duration-200 hover:border-[var(--agent-tone)] hover:shadow-[0_0_18px_var(--agent-halo)]"
      style={
        {
          "--agent-tone": agent.tone,
          "--agent-halo": `${agent.tone}40`,
          borderColor: active ? agent.tone : "var(--line)",
          background: active
            ? `color-mix(in oklab, ${agent.tone} 10%, transparent)`
            : "color-mix(in oklab, var(--card) 40%, transparent)",
          boxShadow: active ? `0 0 18px ${agent.tone}40` : undefined,
        } as CSSProperties
      }
    >
      <img src={agent.logo} alt="" className="h-7 w-7 rounded-[6px] object-cover" />
      <span
        className={active ? "" : "text-muted-foreground"}
        style={active ? { color: agent.tone } : undefined}
      >
        {agent.shortLabel}
      </span>
    </Link>
  );
}

export function LayerRail() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav
      aria-label="Capas del Motor"
      className="j-scroll fixed top-14 bottom-0 left-0 z-30 hidden w-[88px] flex-col items-center gap-1 overflow-x-hidden overflow-y-auto border-r pt-3 pb-3 md:flex md:bottom-11"
      style={{ borderColor: "var(--line)" }}
    >
      {PRIMARY_LAYERS.map((item) => (
        <LayerButton key={item.to} item={item} active={isRailItemActive(pathname, item)} />
      ))}
      <span aria-hidden className="h-px w-10 shrink-0" style={{ background: "var(--line)" }} />
      {SECONDARY_VIEWS.map((item) => (
        <LayerButton key={item.to} item={item} active={isRailItemActive(pathname, item)} />
      ))}
      <span aria-hidden className="h-px w-10 shrink-0" style={{ background: "var(--line)" }} />
      <span
        aria-hidden
        className="shrink-0 font-mono text-[8px] leading-none tracking-[0.18em] text-muted-foreground uppercase"
      >
        {"// asistentes"}
      </span>
      {AGENT_SHORTCUTS.map((agent) => (
        <AgentButton key={agent.to} agent={agent} active={isRailItemActive(pathname, agent)} />
      ))}
      <span className="flex-1" />
      <LayerButton
        item={SETTINGS_ITEM}
        active={isRailItemActive(pathname, SETTINGS_ITEM)}
        compact
      />
    </nav>
  );
}

/* Lista vertical para el drawer mobile — mismos destinos, con labels. */
export function RailNavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const renderRow = (item: RailItem) => {
    const active = isRailItemActive(pathname, item);
    return (
      <Link
        key={item.to}
        to={item.to}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={`flex items-center gap-3 rounded-md px-3 py-2.5 font-sans text-sm font-semibold tracking-wide uppercase transition-colors ${
          active ? "bg-gold text-background" : "text-foreground hover:text-gold"
        }`}
      >
        <span aria-hidden className="w-5 text-center text-base">
          {item.glyph ?? item.icon}
        </span>
        {item.label}
      </Link>
    );
  };
  return (
    <nav aria-label="Capas del Motor" className="flex flex-col gap-1 p-3">
      <div className="mb-1 px-3 pt-2 font-mono text-[10px] tracking-[0.22em] text-gold uppercase">
        // capas
      </div>
      {PRIMARY_LAYERS.map(renderRow)}
      <div className="mt-3 mb-1 px-3 font-mono text-[10px] tracking-[0.22em] text-gold uppercase">
        // vistas
      </div>
      {SECONDARY_VIEWS.map(renderRow)}
      <div className="mt-3 mb-1 px-3 font-mono text-[10px] tracking-[0.22em] text-gold uppercase">
        // asistentes
      </div>
      {AGENT_SHORTCUTS.map((agent) => {
        const active = isRailItemActive(pathname, agent);
        return (
          <Link
            key={agent.to}
            to={agent.to}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            aria-label={agent.label}
            className={`flex items-center gap-3 rounded-md px-3 py-2.5 font-sans text-sm font-semibold tracking-wide uppercase transition-colors ${
              active ? "text-background" : "text-foreground hover:text-[var(--agent-tone)]"
            }`}
            style={
              {
                "--agent-tone": agent.tone,
                background: active ? agent.tone : undefined,
              } as CSSProperties
            }
          >
            <img
              src={agent.logo}
              alt=""
              aria-hidden
              className="h-5 w-5 rounded-[4px] object-cover"
            />
            {agent.label}
          </Link>
        );
      })}
      <div className="mt-3" />
      {renderRow(SETTINGS_ITEM)}
    </nav>
  );
}
