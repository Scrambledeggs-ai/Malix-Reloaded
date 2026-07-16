import { createFileRoute, Link } from "@tanstack/react-router";
import type { Workspace } from "@/lib/mock-data";
import { workspaceCoverClasses } from "@/lib/workspace-covers";
import { ArrowUpRight } from "lucide-react";
import { useLiveData } from "@/lib/use-live-data";
import { agoFromMs } from "@/components/agentes/util";
import { ContentPage } from "@/components/jarvis/stage";
import { HudCard, HudTag } from "@/components/jarvis/hud";

// Traducción display-time del formato inglés del aggregator (contrato: el
// JSON no se toca). Variante completa: "just now"→"ahora mismo",
// "never"→"nunca", "—" passthrough, guard anti doble-prefijo.
function agoEs(s: string | undefined | null): string {
  if (!s || s === "—") return "—";
  if (/^never$/i.test(s)) return "nunca";
  return s
    .replace(/^just now$/i, "ahora mismo")
    .replace(/ ago$/, "")
    .replace(/^(?!hace |ahora )/, "hace ");
}

// Inicial del basename (último segmento del path), no del "/" inicial.
// "/Users/op/Engine" → "E". Ambos separadores: data Windows trae backslashes.
function workspaceInitial(name: string | undefined | null): string {
  const segs = (name ?? "").split(/[\\/]/).filter(Boolean);
  const base = segs[segs.length - 1] ?? name ?? "";
  return (base.match(/[a-zA-Z0-9]/)?.[0] ?? "·").toUpperCase();
}

// Clave de match runs↔proyecto: el aggregator emite
// run.workspace como los últimos 2 segmentos del cwd de la sesión
// ("Documents/Media Buyer"). Normalizamos ambos separadores (data Windows
// trae backslashes) y case.
function tail2Key(p: unknown): string {
  const segs = String(p ?? "")
    .split(/[\\/]/)
    .filter(Boolean);
  return segs.slice(-2).join("/").toLowerCase();
}

// Filas Workspace mínimas desde recentProjects del aggregator.
// recentProjects.key es el path slugificado (contrato de URL /workspaces/$id);
// sessions, lastActiveAgo y lastActiveMs son datos directos del proyecto, y
// activeSkills/feedRuns salen del cruce REAL con ld.runs (skills únicas de
// las sesiones del workspace en el feed top-N). El resto se fabrica como
// 0/[]/'' a propósito para que los gates >0/length>0 muestren "—" u oculten
// la fila en vez de inventar números (contrato de honestidad iter 40).
type WorkspaceRow = Workspace & { lastActiveMs: number; feedRuns: number; costTotal: number };

function buildWorkspacesFromLive(ld: any): WorkspaceRow[] {
  const projects = ld?.recentProjects;
  if (!Array.isArray(projects)) return [];
  // Un solo pase sobre el feed de runs: skills únicas + conteo de sesiones
  // por workspace (key = últimos 2 segmentos del cwd, normalizados).
  const runs: any[] = Array.isArray(ld?.runs) ? ld.runs : [];
  const skillsByKey = new Map<string, Set<string>>();
  const runCountByKey = new Map<string, number>();
  for (const r of runs) {
    const k = tail2Key(r?.workspace);
    if (!k || k === "—") continue;
    runCountByKey.set(k, (runCountByKey.get(k) ?? 0) + 1);
    const s = typeof r?.skill === "string" ? r.skill.trim() : "";
    if (!s || s === "—") continue; // "—" = sesión sin skill, no es una skill
    if (!skillsByKey.has(k)) skillsByKey.set(k, new Set());
    skillsByKey.get(k)!.add(s);
  }
  return projects.map((p: any): WorkspaceRow => {
    const path = String(p?.displayName ?? p?.key ?? "—");
    // Título corto (últimos 1-2 segmentos), path completo como subtítulo —
    // mismo patrón que settings.tsx. Split en ambos separadores: la data de
    // un miembro Windows trae backslashes (C:\Users\operator\…).
    const segments = path.split(/[\\/]/).filter(Boolean);
    const shortName = segments.slice(-2).join("/") || path;
    const matchKey = tail2Key(path);
    return {
      id: String(p?.key ?? ""),
      name: shortName,
      path,
      claudeMdStatus: "needs review",
      lastRun: String(p?.lastActiveAgo ?? "—"),
      // Epoch real para derivar "hace X" en vivo (mismo patrón que el home);
      // 0 = ausente → fallback al string traducido del escaneo.
      lastActiveMs: Number(p?.lastActiveMs) || 0,
      // Skills REALES usadas en las sesiones de este workspace dentro del
      // feed de runs (top-N) — cero inventos: sin match, lista vacía.
      activeSkills: [...(skillsByKey.get(matchKey) ?? [])],
      feedRuns: runCountByKey.get(matchKey) ?? 0,
      recentFiles: [],
      recentOutputs: [],
      memoryFreshness: 0,
      usageToday: 0,
      costTotal: typeof p?.cost_usd === "number" ? p.cost_usd : 0,
      runs7d: Number(p?.sessions ?? 0) || 0,
      description: "",
      summary: "",
      memoryFiles: [],
      sessions: [],
      warnings: [],
    };
  });
}

export const Route = createFileRoute("/workspaces/")({
  head: () => ({
    meta: [
      { title: "Workspaces — Motor Agéntico" },
      {
        name: "description",
        content:
          "Los workspaces de proyectos de Claude Code con actividad más reciente — cover, estado y señales en vivo.",
      },
    ],
  }),
  component: WorkspacesPage,
});

function WorkspacesPage() {
  const ld = useLiveData();
  // __loading suprime el badge durante el fetch inicial (no es demo, es carga).
  const isDemoData = ld?.isExample === true && ld?.__loading !== true;
  const workspaces: WorkspaceRow[] = buildWorkspacesFromLive(ld);
  // Total real de proyectos con actividad (summary.projectsTracked) — el
  // aggregator capea recentProjects a los 10 más recientes, así que el header
  // debe decir que esto es un subconjunto, no "todos". Si el campo falta, se
  // omite la afirmación (cero números inventados).
  const projectsTracked = Number(ld?.summary?.projectsTracked ?? 0);
  return (
    <ContentPage wide>
      <header className="mb-8 border-b pb-6" style={{ borderColor: "var(--line)" }}>
        <div className="section-band mb-3">
          <div className="eyebrow inline-flex items-center gap-2">
            <span>workspaces</span>
            {isDemoData && (
              <span
                title="Datos de demo incluidos en el repo. Corre `bun run aggregate` para poblar con tu actividad real de ~/.claude/."
                className="rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-[0.18em]"
                style={{
                  background: "rgba(251, 191, 36, 0.14)",
                  color: "#fbbf24",
                  border: "1px solid rgba(251, 191, 36, 0.3)",
                }}
              >
                DATOS DEMO
              </span>
            )}
          </div>
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight md:text-4xl">
          <span className="text-gold tabular-nums">{workspaces.length}</span>{" "}
          <span className="font-sans font-normal text-muted-foreground/70">
            {projectsTracked > workspaces.length
              ? `más recientes · de ${projectsTracked} proyectos con actividad`
              : `proyecto${workspaces.length === 1 ? "" : "s"} reciente${workspaces.length === 1 ? "" : "s"}`}
          </span>
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Cada carpeta tiene su propio CLAUDE.md, memoria y skills activas.
        </p>
      </header>

      {workspaces.length === 0 ? (
        <HudCard interactive={false} className="p-10 text-center">
          <p className="text-[13px] text-muted-foreground">
            Aún no detectamos workspaces de proyectos. Corre una sesión de Claude Code en alguna de
            tus carpetas de proyecto y vuelve a correr{" "}
            <code className="font-mono text-gold-hi">bun run aggregate</code>.
          </p>
        </HudCard>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {workspaces.map((ws) => (
            <Link
              key={ws.id}
              to="/workspaces/$id"
              params={{ id: ws.id }}
              className="group block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              <HudCard className="h-full !p-0">
                <div className="p-3 pb-0">
                  <div
                    className={`relative aspect-[16/9] overflow-hidden rounded-lg border ${workspaceCoverClasses[ws.id] ?? "bg-black/40"}`}
                    style={{ borderColor: "var(--line)" }}
                  >
                    {/* Inicial del proyecto en Orbitron dorado sobre el cover —
                        identidad visual única por workspace. Reemplaza el
                        ícono "imagen" genérico que leía como preview rota. */}
                    <div className="absolute inset-0 flex select-none items-center justify-center">
                      <span
                        aria-hidden
                        className="leading-none"
                        style={{
                          fontFamily: "var(--font-pixel)",
                          fontSize: "46px",
                          color: "rgba(255, 212, 0, 0.32)",
                          textShadow: "0 0 18px rgba(255, 212, 0, 0.15)",
                        }}
                      >
                        {workspaceInitial(ws.name)}
                      </span>
                    </div>
                    {/* Malix: gasto acumulado real del proyecto (suma de
                        runs.cost por projKey) — el badge decía "hoy" pero
                        usageToday nunca se llenó (aggregator no lo emitía);
                        ahora usa el gasto acumulado real, sin fingir ventana
                        diaria que no existe. */}
                    {ws.costTotal > 0 && (
                      <div
                        className="absolute top-2 right-2 rounded-full border bg-background/85 px-2 py-0.5 font-mono text-[10px] tabular-nums text-gold backdrop-blur"
                        style={{ borderColor: "var(--line)" }}
                      >
                        ${ws.costTotal.toFixed(2)}
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-4">
                  <div className="mb-3">
                    <div className="truncate text-base font-semibold tracking-tight text-foreground">
                      {ws.name}
                    </div>
                    <div
                      className="truncate font-mono text-[11px] text-muted-foreground/80"
                      title={ws.path}
                    >
                      {ws.path?.replace(/\/{2,}/g, "/")}
                    </div>
                  </div>
                  <div className="mb-3 grid grid-cols-3 gap-2">
                    {/* "Sesiones" a secas: el campo sessions del aggregator es
                        el total histórico del proyecto, sin ventana temporal —
                        etiquetarlo "7d" era una ventana inventada. */}
                    <Stat label="Sesiones" value={ws.runs7d.toString()} />
                    <Stat
                      label="Memoria"
                      value={ws.memoryFreshness > 0 ? `${ws.memoryFreshness}%` : "—"}
                      warn={ws.memoryFreshness > 0 && ws.memoryFreshness < 50}
                    />
                    {/* "hace X" EN VIVO desde el epoch (mismo patrón que el
                        home): el string del escaneo queda congelado y diverge.
                        Date.now() acá es seguro: con EMPTY pre-hidratación no
                        hay filas, así que esto solo renderiza post-fetch. */}
                    <Stat
                      label="Última"
                      value={ws.lastActiveMs > 0 ? agoFromMs(ws.lastActiveMs) : agoEs(ws.lastRun)}
                    />
                  </div>

                  {ws.activeSkills.length > 0 && (
                    <div className="mb-3 flex flex-wrap gap-1">
                      {ws.activeSkills.slice(0, 3).map((s) => (
                        <span
                          key={s}
                          className="max-w-full truncate rounded-md border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                          style={{ borderColor: "var(--line)", background: "rgba(0,0,0,0.3)" }}
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  )}

                  <div
                    className="flex items-center justify-between border-t pt-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground"
                    style={{ borderColor: "var(--line)" }}
                  >
                    {/* Dato real del cruce con ld.runs: skills
                        únicas y sesiones del workspace en el feed top-N de
                        ejecuciones. Sin match → se dice, no se inventa. */}
                    <span className="truncate">
                      {ws.feedRuns > 0
                        ? `${ws.feedRuns} en el feed · ${ws.activeSkills.length} skill${ws.activeSkills.length === 1 ? "" : "s"}`
                        : "sin sesiones en el feed reciente"}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-gold opacity-0 transition-opacity group-hover:opacity-100" />
                  </div>
                </div>
              </HudCard>
            </Link>
          ))}
        </div>
      )}
    </ContentPage>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div>
      <HudTag className="block">{label}</HudTag>
      <div
        className="mt-0.5 truncate font-display text-sm font-bold tabular-nums"
        style={{ color: warn ? "var(--hud-orange)" : "var(--foreground)" }}
        title={value}
      >
        {value}
      </div>
    </div>
  );
}
