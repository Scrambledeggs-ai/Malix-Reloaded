import { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useNavigate } from "@tanstack/react-router";
import {
  Home,
  Sparkles,
  Brain,
  Activity,
  Settings as SettingsIcon,
  Share2,
  FolderGit2,
  Search,
  CornerDownLeft,
  Compass,
  DollarSign,
  Moon,
  Bot,
  type LucideIcon,
} from "lucide-react";
import hermesIcon from "@/assets/logos/hermes-nous-icon.jpeg";
import openclawIcon from "@/assets/logos/openclaw-icon.jpeg";
import { TOUR_EVENT } from "@/components/jarvis/guided-tour";

type Command = {
  label: string;
  to: string;
  hint: string;
  keywords: string;
  icon?: LucideIcon;
  logo?: string;
};

// Catálogo de comandos = rutas navegables del cockpit (capas JARVIS v2 +
// vistas de trabajo). keywords incluye sinónimos/sin-acentos para que el
// filtro sea tolerante a cómo escribe el operador.
const COMMANDS: Command[] = [
  {
    label: "Vista",
    to: "/",
    hint: "Núcleo del operador",
    keywords: "vista inicio home dashboard panel vistazo nucleo reactor overview",
    icon: Home,
  },
  {
    label: "Costo",
    to: "/costo",
    hint: "Inteligencia de costo",
    keywords: "costo cost gasto spend tokens suscripciones roi ventana uso",
    icon: DollarSign,
  },
  {
    label: "Memoria",
    to: "/memory",
    hint: "Grafo de memoria",
    keywords: "memoria memory grafo graph recuerdos pinecone obsidian",
    icon: Brain,
  },
  {
    label: "Sueño",
    to: "/dream",
    hint: "Revisión del Sueño",
    keywords: "sueno dream revision prescripciones nocturno ideas",
    icon: Moon,
  },
  {
    label: "Agentes",
    to: "/agents",
    hint: "Agentes conectados",
    keywords: "agentes agents despiertos canales cron automatizaciones conexiones",
    icon: Bot,
  },
  {
    label: "Skills",
    to: "/skills",
    hint: "Tu arsenal",
    keywords: "skills habilidades catalogo arsenal tiempo ahorrado calibracion",
    icon: Sparkles,
  },
  {
    label: "Actividad",
    to: "/activity",
    hint: "Runs y eventos",
    keywords: "actividad activity runs ejecuciones eventos historial sesiones",
    icon: Activity,
  },
  {
    label: "Ajustes",
    to: "/settings",
    hint: "Fuentes de solo lectura",
    keywords: "configuracion settings ajustes preferencias cuenta wizard",
    icon: SettingsIcon,
  },
  {
    label: "Hermes Agent",
    to: "/agents/hermes",
    hint: "Integración",
    keywords: "hermes agent agente chat nous",
    logo: hermesIcon,
  },
  {
    label: "OpenClaw",
    to: "/agents/openclaw",
    hint: "Integración",
    keywords: "openclaw claw coding agente",
    logo: openclawIcon,
  },
  {
    label: "Compartir",
    to: "/share",
    hint: "Muestra tu ROI",
    keywords: "compartir share roi tarjeta export",
    icon: Share2,
  },
  {
    label: "Proyectos",
    to: "/workspaces",
    hint: "Carpetas de proyecto",
    keywords: "workspaces proyectos carpetas folders repos",
    icon: FolderGit2,
  },
  {
    label: "Recorrido guiado",
    to: "__tour",
    hint: "Tour por todas las capas",
    keywords: "recorrido tour guia walkthrough onboarding ayuda como funciona",
    icon: Compass,
  },
];

// Quita acentos para que el filtro tolere "configuracion" ≈ "configuración".
// RegExp por string para no depender de caracteres combining literales.
const DIACRITICS = new RegExp("[\\u0300-\\u036f]", "g");
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(DIACRITICS, "");

/**
 * CommandPalette — buscador global estilo ⌘K. Reemplaza la caja de
 * búsqueda decorativa que prometía atajo pero no hacía nada. Filtra el
 * catálogo de rutas por label/keywords y navega con Enter o click.
 * Navegación con ↑/↓, selección con Enter, cierre con Esc (Radix).
 *
 * El listener global ⌘K/Ctrl+K vive acá y togglea `open` vía
 * onOpenChange del padre, así también funciona el atajo aunque el foco
 * esté en cualquier parte de la app.
 */
export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Atajo global ⌘K / Ctrl+K para abrir/cerrar.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  // Reset del query/selección y foco al abrir.
  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
      // foco diferido un tick para que el input ya esté montado
      const id = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  const results = useMemo(() => {
    const q = norm(query.trim());
    if (!q) return COMMANDS;
    return COMMANDS.filter((c) => norm(`${c.label} ${c.keywords} ${c.hint}`).includes(q));
  }, [query]);

  // Mantener activeIdx dentro de rango cuando cambian los resultados.
  useEffect(() => {
    setActiveIdx((i) => Math.min(i, Math.max(0, results.length - 1)));
  }, [results.length]);

  const go = (to: string) => {
    onOpenChange(false);
    // Entrada especial: "__tour" no navega — dispara el recorrido guiado.
    if (to === "__tour") {
      window.dispatchEvent(new CustomEvent(TOUR_EVENT));
      return;
    }
    void navigate({ to });
  };

  const onInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const sel = results[activeIdx];
      if (sel) go(sel.to);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <Dialog.Content
          aria-label="Buscar y navegar"
          className="fixed left-1/2 top-[18%] z-[61] w-[92vw] max-w-[560px] -translate-x-1/2 border border-border bg-popover shadow-2xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
          style={{ borderRadius: "var(--radius)" }}
        >
          <Dialog.Title className="sr-only">Buscar skills, memorias, runs</Dialog.Title>
          <Dialog.Description className="sr-only">
            Escribe para filtrar secciones del cockpit y navega con Enter.
          </Dialog.Description>

          <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onInputKeyDown}
              placeholder="Buscar skills, memorias, runs…"
              className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/60"
              aria-label="Buscar"
            />
            <span className="px-1.5 py-px border border-border text-[10px] font-mono text-muted-foreground/70 shrink-0">
              ESC
            </span>
          </div>

          <div className="max-h-[320px] overflow-y-auto py-1.5">
            {results.length === 0 ? (
              <div className="px-4 py-8 text-center text-[13px] text-muted-foreground">
                Sin resultados para <span className="text-foreground font-medium">“{query}”</span>
              </div>
            ) : (
              results.map((c, i) => {
                const Icon = c.icon;
                const active = i === activeIdx;
                return (
                  <button
                    key={c.to}
                    type="button"
                    onClick={() => go(c.to)}
                    onMouseEnter={() => setActiveIdx(i)}
                    className={`group flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                      active
                        ? "bg-[var(--gold)] text-[var(--background)]"
                        : "text-foreground hover:bg-accent/60"
                    }`}
                  >
                    <span className="grid h-6 w-6 place-items-center shrink-0">
                      {c.logo ? (
                        <img src={c.logo} alt="" className="h-5 w-5 rounded-[4px] object-cover" />
                      ) : Icon ? (
                        <Icon className="h-4 w-4" />
                      ) : null}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="text-[13px] font-medium block leading-tight">{c.label}</span>
                      <span
                        className={`text-[11px] block leading-tight ${
                          active ? "text-[var(--background)]/70" : "text-muted-foreground"
                        }`}
                      >
                        {c.hint}
                      </span>
                    </span>
                    {active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />}
                  </button>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border px-4 py-2 text-[10px] font-mono text-muted-foreground/60">
            <span>↑↓ navegar · ↵ ir · esc cerrar</span>
            <span className="uppercase tracking-[0.18em]" style={{ color: "var(--gold)" }}>
              /imperio
            </span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
