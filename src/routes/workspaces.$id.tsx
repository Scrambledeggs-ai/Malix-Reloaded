import { createFileRoute, Link } from "@tanstack/react-router";
import { StatusPill } from "@/components/status-pill";
import type { Workspace } from "@/lib/mock-data";
import { ArrowLeft, AlertTriangle, FileText, Sparkles, Activity } from "lucide-react";
import { useLiveData } from "@/lib/use-live-data";
import { agoFromMs } from "@/components/agentes/util";
import { ContentPage } from "@/components/jarvis/stage";
import { HudCard, HudTag, DHead } from "@/components/jarvis/hud";

/*
 * Detalle de workspace — el detalle ya no
 * queda vacío "hasta que el aggregator emita datos por-workspace" — los datos
 * EXISTEN en live-data cruzando campos:
 *   - ld.runs[].workspace = últimos 2 segmentos del cwd de la sesión
 *     ("Desktop/Community OS Ben") → match contra el path del proyecto.
 *   - ld.memory.nodes[] kind==="file" cuelgan de un nodo kind==="workspace"
 *     vía workspaceId → match por slug del path / nombre.
 * Regla intacta: CERO números inventados — cada sección declara honesto
 * cuando el cruce no encuentra nada (el feed de runs es top-N, se dice).
 */

// Traducción display-time del formato inglés del aggregator (el JSON no se
// toca). Esta variante además mapea "never"→"nunca" y passthrough de "—".
function agoEs(s: string | undefined | null): string {
  if (!s || s === "—") return "—";
  if (/^never$/i.test(s)) return "nunca";
  return s
    .replace(/^just now$/i, "ahora mismo")
    .replace(/ ago$/, "")
    .replace(/^(?!hace |ahora )/, "hace ");
}

// Variante estricta para runs/memoria (mismos guards que /activity): SOLO se
// prefija "hace " a relativos pasados válidos ("3h", "19d") — cualquier otro
// valor (ISO, "in 3h", basura) degrada a "—" en vez de fabricar un "hace
// <lo que sea>" absurdo.
function agoRunEs(s: unknown): string {
  if (typeof s !== "string" || !s) return "—";
  const t = s.trim();
  if (/^(just now|ahora mismo)$/i.test(t)) return "ahora mismo";
  const rel = t.replace(/^hace\s+/i, "").replace(/\s+ago$/i, "");
  if (/^\d+\s*[smhd]\b/i.test(rel)) return `hace ${rel}`;
  return "—";
}

// "19d ago" / "3h ago" / "just now" → minutos (para ordenar los runs por
// recencia). null = no parseable: esas filas van al final, nunca se inventa.
function agoToMinutes(s: unknown): number | null {
  if (typeof s !== "string" || !s) return null;
  if (/just now|ahora/i.test(s)) return 0;
  const m = /^(\d+)\s*([mhd])\b/i.exec(s.trim());
  if (!m) return null;
  const n = parseInt(m[1], 10);
  const unit = m[2].toLowerCase();
  return unit === "m" ? n : unit === "h" ? n * 60 : n * 1440;
}

// Id real del aggregator → nombre EXACTO legible del modelo (mismo helper
// que /activity, duplicado a propósito: los route files son code-split y no
// se importan entre sí). "claude-opus-4-8" → "Opus 4.8", "gpt-5-4" → "GPT-5.4".
function prettyModelName(m: string): string {
  const raw = (m || "").trim();
  if (!raw) return "";
  let s = raw
    .toLowerCase()
    .replace(/^[a-z0-9._-]*\//, "")
    .replace(/^(?:claude|anthropic)-/, "");
  const gpt = /^gpt[-.]?(.*)$/.exec(s);
  if (gpt) {
    const ver = gpt[1].replace(/-(?=\d)/g, ".");
    return ver ? `GPT-${ver}` : "GPT";
  }
  const isNum = (p: string) => /^\d+(?:\.\d+)*$/.test(p);
  const parts = s.split("-").filter((p) => p && !/^\d{8}$/.test(p));
  if (parts.length === 0) return raw;
  const out: string[] = [];
  for (const p of parts) {
    if (isNum(p) && out.length > 0 && isNum(out[out.length - 1].split(" ").pop() || "")) {
      out[out.length - 1] += `.${p}`;
    } else {
      out.push(isNum(p) ? p : p.charAt(0).toUpperCase() + p.slice(1));
    }
  }
  return out.join(" ");
}

// Inicial del basename del path — soporta backslashes de data Windows.
function workspaceInitial(name: string | undefined | null): string {
  const segs = (name ?? "").split(/[\\/]/).filter(Boolean);
  const base = segs[segs.length - 1] ?? name ?? "";
  return (base.match(/[a-zA-Z0-9]/)?.[0] ?? "·").toUpperCase();
}

// Clave de match runs↔proyecto: el aggregator emite run.workspace como los
// últimos 2 segmentos del cwd ("Documents/Media Buyer"). Normalizamos ambos
// separadores (data Windows trae backslashes) y case.
function tail2Key(p: unknown): string {
  const segs = String(p ?? "")
    .split(/[\\/]/)
    .filter(Boolean);
  return segs.slice(-2).join("/").toLowerCase();
}

// Runs del feed que pertenecen a este workspace. El feed es top-N (hoy 50):
// que no haya match NO significa "nunca corrió", solo que no está en la
// ventana — los empty-states lo dicen explícito.
function runsForWorkspace(ld: any, path: string): { all: any[]; mine: any[] } {
  const all: any[] = Array.isArray(ld?.runs)
    ? ld.runs.filter((r: any) => r && typeof r === "object")
    : [];
  const key = tail2Key(path);
  if (!key || key === "—") return { all, mine: [] };
  const mine = all.filter((r) => {
    const rk = tail2Key(r?.workspace);
    return rk !== "" && rk !== "—" && rk === key;
  });
  return { all, mine };
}

// Matchea el nodo de memoria kind==="workspace" con el proyecto: primero por
// workspaceId ("claude-<path slugificado>-root", contrato del aggregator),
// después por nombre === último segmento del path. null = sin memoria
// vinculada → la sección muestra empty state honesto.
function matchMemoryWorkspace(ld: any, path: string): any | null {
  const nodes: any[] = Array.isArray(ld?.memory?.nodes) ? ld.memory.nodes : [];
  const wsNodes = nodes.filter(
    (n) => n && n.kind === "workspace" && typeof n.workspaceId === "string",
  );
  if (wsNodes.length === 0) return null;
  const slug = String(path ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug) {
    const byId = wsNodes.find((n) => n.workspaceId.toLowerCase() === `claude-${slug}-root`);
    if (byId) return byId;
  }
  const last =
    String(path ?? "")
      .split(/[\\/]/)
      .filter(Boolean)
      .pop()
      ?.toLowerCase() ?? "";
  if (!last) return null;
  return wsNodes.find((n) => String(n?.name ?? "").toLowerCase() === last) ?? null;
}

// Igual que en el índice: solo lastActiveAgo, lastActiveMs y sessions son
// datos directos del proyecto; el resto del shape Workspace se fabrica
// vacío/0 para que los gates rindan "—" en vez de inventar. Las secciones
// ricas de abajo NO usan estos campos — cruzan ld.runs / ld.memory en vivo.
type WorkspaceRow = Workspace & { lastActiveMs: number };

function buildLiveWorkspaces(ld: any): WorkspaceRow[] {
  const projects = ld?.recentProjects;
  if (!Array.isArray(projects)) return [];
  return projects.map((p: any): WorkspaceRow => {
    const path = String(p?.displayName ?? p?.key ?? "—");
    // Título corto (últimos 1-2 segmentos), path completo como subtítulo —
    // mismo patrón que settings.tsx. Split en ambos separadores: la data de
    // un miembro Windows trae backslashes (C:\Users\operator\…).
    const segments = path.split(/[\\/]/).filter(Boolean);
    const shortName = segments.slice(-2).join("/") || path;
    return {
      id: String(p?.key ?? ""),
      name: shortName,
      path,
      claudeMdStatus: "needs review",
      lastRun: String(p?.lastActiveAgo ?? "—"),
      // Epoch real para derivar "hace X" en vivo (mismo patrón que el home);
      // 0 = ausente → fallback al string traducido del escaneo.
      lastActiveMs: Number(p?.lastActiveMs) || 0,
      activeSkills: [],
      recentFiles: [],
      recentOutputs: [],
      memoryFreshness: 0,
      usageToday: 0,
      runs7d: Number(p?.sessions ?? 0) || 0,
      description: "",
      summary: "",
      memoryFiles: [],
      sessions: [],
      warnings: [],
    };
  });
}

export const Route = createFileRoute("/workspaces/$id")({
  head: () => ({
    meta: [
      { title: "Workspace — Motor Agéntico" },
      { name: "description", content: "Detalles del workspace" },
    ],
  }),
  component: WorkspaceDetail,
  notFoundComponent: () => (
    <ContentPage>
      <div className="text-sm">
        Workspace no encontrado.{" "}
        <Link to="/workspaces" className="text-gold underline">
          Volver
        </Link>
      </div>
    </ContentPage>
  ),
  errorComponent: ({ error }) => (
    <ContentPage>
      <div className="text-sm text-red-500">{error.message}</div>
    </ContentPage>
  ),
});

function WorkspaceDetail() {
  const ld = useLiveData();
  // __loading suprime el badge durante el fetch inicial (no es demo, es carga).
  const isDemoData = ld?.isExample === true && ld?.__loading !== true;
  const allWorkspaces = buildLiveWorkspaces(ld);
  const { id } = Route.useParams();
  const ws = allWorkspaces.find((w) => w.id === id);

  if (!ws) {
    return (
      <ContentPage>
        <div className="text-sm">
          Workspace no encontrado.{" "}
          <Link to="/workspaces" className="text-gold underline">
            Volver
          </Link>
        </div>
      </ContentPage>
    );
  }

  // ── Cruce con ld.runs (feed top-N de ejecuciones) ──
  const { all: allRuns, mine: wsRuns } = runsForWorkspace(ld, ws.path);
  // Más recientes primero; sin `started` parseable van al final (jamás se
  // inventa un orden).
  const sortedRuns = [...wsRuns].sort((a, b) => {
    const ma = agoToMinutes(a?.started);
    const mb = agoToMinutes(b?.started);
    if (ma === null && mb === null) return 0;
    if (ma === null) return 1;
    if (mb === null) return -1;
    return ma - mb;
  });
  const recentRuns = sortedRuns.slice(0, 10);

  // Skills únicas de esos runs, con conteo. "—" del aggregator = sesión sin
  // skill, se excluye (no es una skill).
  const skillCounts = new Map<string, number>();
  for (const r of wsRuns) {
    const s = typeof r?.skill === "string" ? r.skill.trim() : "";
    if (!s || s === "—") continue;
    skillCounts.set(s, (skillCounts.get(s) ?? 0) + 1);
  }
  const skills = [...skillCounts.entries()].sort((a, b) => b[1] - a[1]);

  // Costo real sumado de los runs matcheados — SOLO si hay matches con cost
  // numérico (cero números inventados).
  const costRuns = wsRuns.filter((r) => Number.isFinite(r?.cost));
  const matchedCost = costRuns.reduce((sum, r) => sum + r.cost, 0);

  // ── Cruce con ld.memory.nodes (archivos de memoria del workspace) ──
  const memWsNode = matchMemoryWorkspace(ld, ws.path);
  const memNodes: any[] = Array.isArray(ld?.memory?.nodes) ? ld.memory.nodes : [];
  const memFiles = memWsNode
    ? memNodes.filter((n) => n && n.kind === "file" && n.workspaceId === memWsNode.workspaceId)
    : [];
  const shownMemFiles = memFiles.slice(0, 10);
  // Frescura real del nodo de memoria matcheado (el aggregator SÍ la emite a
  // nivel workspace de memoria); sin match → "—" honesto.
  const freshness =
    memWsNode && Number.isFinite(memWsNode?.freshness) ? Number(memWsNode.freshness) : null;

  return (
    <ContentPage wide>
      <div className="section-band mb-2">
        <div className="eyebrow inline-flex items-center gap-2">
          <span>workspace</span>
          {isDemoData && (
            <span
              title="Datos sample que ship con este repo. Corre `bun run scripts/aggregate.ts` para poblar con tu actividad real de ~/.claude/."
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
      <Link
        to="/workspaces"
        className="mb-4 inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider text-muted-foreground transition-colors hover:text-gold"
      >
        <ArrowLeft className="h-3 w-3" /> Todos los workspaces
      </Link>

      <header className="mb-6 flex items-center gap-4">
        <div
          aria-hidden
          className="flex h-14 w-14 shrink-0 select-none items-center justify-center rounded-[10px] border"
          style={{
            borderColor: "var(--line)",
            background: "var(--hud-panel)",
            fontFamily: "var(--font-pixel)",
            fontSize: "26px",
            color: "rgba(255, 212, 0, 0.5)",
            textShadow: "0 0 14px rgba(255, 212, 0, 0.2)",
          }}
        >
          {workspaceInitial(ws.name)}
        </div>
        <div className="min-w-0">
          <h1 className="truncate font-display text-2xl font-bold tracking-tight md:text-3xl">
            {ws.name}
          </h1>
          <p className="truncate font-mono text-[11px] text-muted-foreground" title={ws.path}>
            {ws.path?.replace(/\/{2,}/g, "/")}
          </p>
        </div>
      </header>

      {/* KPIs: cada valor sale de un cruce real o rinde "—" con el porqué. */}
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {/* "Sesiones" a secas: el campo sessions del aggregator es el total
            histórico, sin ventana — "(7d)" era una ventana inventada. */}
        <Kpi label="Sesiones" value={ws.runs7d.toString()} tone="gold" />
        {/* "hace X" EN VIVO desde el epoch (mismo patrón que el home): el
            string del escaneo queda congelado y diverge. Date.now() acá es
            seguro: con EMPTY pre-hidratación no hay filas y esta rama solo
            renderiza post-fetch. */}
        <Kpi
          label="Última sesión"
          value={ws.lastActiveMs > 0 ? agoFromMs(ws.lastActiveMs) : agoEs(ws.lastRun)}
        />
        <Kpi
          label="Costo registrado"
          value={costRuns.length > 0 ? `$${matchedCost.toFixed(2)}` : "—"}
          hint={
            costRuns.length > 0
              ? `Suma de ${costRuns.length} sesión${costRuns.length === 1 ? "" : "es"} de este workspace en las últimas ${allRuns.length} ejecuciones registradas.`
              : allRuns.length > 0
                ? `Sin sesiones de este workspace en las últimas ${allRuns.length} ejecuciones registradas.`
                : "Aún sin ejecuciones registradas por el aggregator."
          }
        />
        <Kpi
          label="Frescura de memoria"
          value={freshness !== null ? `${freshness}%` : "—"}
          hint={
            freshness !== null
              ? "Frescura del índice de memoria vinculado a este workspace."
              : "Sin memoria vinculada a este workspace en el último escaneo."
          }
        />
      </div>

      {ws.warnings.length > 0 && (
        <HudCard accent="orange" interactive={false} className="mb-6">
          <div
            className="mb-2 flex items-center gap-2 text-sm font-medium"
            style={{ color: "var(--hud-orange)" }}
          >
            <AlertTriangle className="h-4 w-4" /> Problemas abiertos
          </div>
          <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            {ws.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </HudCard>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Section title="Sesiones recientes" icon={<Activity className="h-3.5 w-3.5" />}>
            <ul className="divide-y divide-border">
              {recentRuns.length === 0 ? (
                <li className="p-3 text-xs text-muted-foreground">
                  {allRuns.length > 0
                    ? `Sin sesiones de este workspace en las últimas ${allRuns.length} ejecuciones registradas — el feed del aggregator solo cubre las más recientes de todos tus proyectos.`
                    : "Aún sin ejecuciones registradas. Corre bun run aggregate para poblar el feed."}
                </li>
              ) : (
                recentRuns.map((r, i) => (
                  <li
                    key={typeof r?.id === "string" ? r.id : `run-${i}`}
                    className="px-3 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {String(r?.id ?? "—")}
                        </span>
                        {typeof r?.model === "string" && r.model && (
                          <span
                            className="rounded-md border px-1.5 py-0.5 font-mono text-[10px] text-gold"
                            style={{ borderColor: "var(--line)", background: "rgba(0,0,0,0.3)" }}
                            title={r.model}
                          >
                            {prettyModelName(r.model)}
                          </span>
                        )}
                        {typeof r?.skill === "string" && r.skill && r.skill !== "—" && (
                          <span
                            className="rounded-md border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                            style={{ borderColor: "var(--line)", background: "rgba(0,0,0,0.3)" }}
                          >
                            {r.skill}
                          </span>
                        )}
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-muted-foreground">
                        <span className="font-mono text-[10px] tabular-nums">
                          {agoRunEs(r?.started)} ·{" "}
                          {typeof r?.duration === "string" && r.duration ? r.duration : "—"} ·{" "}
                          {Number.isFinite(r?.cost) ? `$${r.cost.toFixed(2)}` : "—"}
                        </span>
                        <StatusPill status={r?.status} />
                      </span>
                    </div>
                    {typeof r?.summary === "string" && r.summary.trim() !== "" && (
                      <p className="mt-1 truncate text-[11px] text-muted-foreground/80">
                        {r.summary}
                      </p>
                    )}
                  </li>
                ))
              )}
              {wsRuns.length > recentRuns.length && (
                <li className="p-3 text-[11px] text-muted-foreground/70">
                  Mostrando {recentRuns.length} de {wsRuns.length} sesiones de este workspace en el
                  feed de las últimas {allRuns.length} ejecuciones.
                </li>
              )}
            </ul>
          </Section>
        </div>

        <div className="flex flex-col gap-4">
          <Section title="Skills usadas aquí" icon={<Sparkles className="h-3.5 w-3.5" />}>
            <ul className="divide-y divide-border">
              {skills.length === 0 ? (
                <li className="p-3 text-xs text-muted-foreground">
                  {wsRuns.length === 1
                    ? "La única sesión registrada de este workspace no usó skills."
                    : wsRuns.length > 1
                      ? `Las ${wsRuns.length} sesiones registradas de este workspace no usaron skills.`
                      : `Sin sesiones de este workspace en las últimas ${allRuns.length} ejecuciones — sin skills que mostrar.`}
                </li>
              ) : (
                skills.map(([name, count]) => (
                  <li key={name} className="flex items-center justify-between px-3 py-2 text-xs">
                    <span className="truncate font-mono">{name}</span>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-gold">
                      × {count}
                    </span>
                  </li>
                ))
              )}
            </ul>
          </Section>

          <Section title="Memoria del workspace" icon={<FileText className="h-3.5 w-3.5" />}>
            <ul className="divide-y divide-border">
              {shownMemFiles.length === 0 ? (
                <li className="p-3 text-xs text-muted-foreground">
                  Sin archivos de memoria vinculados a este workspace en el último escaneo.
                </li>
              ) : (
                shownMemFiles.map((m) => (
                  <li
                    key={String(m?.id ?? m?.name)}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <span className="min-w-0 truncate font-mono" title={m?.path}>
                      {String(m?.name ?? "—")}
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-muted-foreground">
                      <span className="font-mono text-[10px] tabular-nums">
                        {agoRunEs(m?.updated)}
                      </span>
                      <StatusPill status={m?.status} />
                    </span>
                  </li>
                ))
              )}
              {memFiles.length > shownMemFiles.length && (
                <li className="p-3 text-[11px] text-muted-foreground/70">
                  Mostrando {shownMemFiles.length} de {memFiles.length} archivos — el grafo completo
                  vive en /memory.
                </li>
              )}
            </ul>
          </Section>
        </div>
      </div>
    </ContentPage>
  );
}

function Kpi({
  label,
  value,
  tone,
  hint,
}: {
  label: string;
  value: string;
  tone?: "gold";
  hint?: string;
}) {
  return (
    <HudCard interactive={false}>
      <HudTag className="block">{label}</HudTag>
      <div
        className="mt-1 font-display text-xl font-bold tabular-nums"
        style={{ color: tone === "gold" ? "var(--gold)" : "var(--foreground)" }}
        title={hint}
      >
        {value}
      </div>
      {hint && <p className="mt-1 text-[10px] leading-snug text-muted-foreground/70">{hint}</p>}
    </HudCard>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <HudCard interactive={false} className="!px-0 !py-0 overflow-hidden">
      <div className="px-3.5 pt-3">
        <DHead icon={icon}>{title}</DHead>
      </div>
      <div className="border-t" style={{ borderColor: "var(--line)" }}>
        {children}
      </div>
    </HudCard>
  );
}
