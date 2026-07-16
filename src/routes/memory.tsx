/*
 * Capa MEMORIA (/memory) — rediseño JARVIS v2.
 *
 * StageLayout: centro = grafo 2.5D determinista (memory-graph-2d, reemplaza
 * three.js) con título/pills/leyenda overlay; panel derecho = "✦ salud de
 * memoria" con métricas reales gated + Actividad reciente + Obsoletas +
 * Faltantes + Índices vectoriales (mudada del home v1, sección 23).
 *
 * Contratos v1 preservados (mapa-memory.md): gates honestos iter 42 (sin
 * data real → 0, jamás conteos mock), mock SOLO en demo (isExample &&
 * !__loading), multi-select de fuentes con protocolo sourceFilter
 * 'all'|id|'multi:a,b', tiles reactivos al filtro, traducción EN→ES de todo
 * timestamp del aggregator, Inspector modal completo por kind.
 */
import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useMemo, useState } from "react";
import { X, Pencil, Cloud, Search } from "lucide-react";
import { memorySignals, memoryEvents, workspaces } from "@/lib/mock-data";
import { useLiveData } from "@/lib/use-live-data";
import { StageLayout } from "@/components/jarvis/stage";
import { DHead, DSub, HudCard, HudTag, Metric } from "@/components/jarvis/hud";
// Import type-only: el componente entra por lazy() para mantener el chunk
// del grafo fuera del bundle inicial de la ruta.
import type { MemNode } from "@/components/jarvis/memory-graph-2d";
import { MemoryGraphLoader } from "@/components/memory-graph-loader";
import claudeLogoPng from "@/assets/claude-logo.webp";
import obsidianLogoSvg from "@/assets/logos/obsidian.svg";
import pineconeIconSvg from "@/assets/logos/pinecone-icon.svg";

const MemoryGraph2D = lazy(() => import("@/components/jarvis/memory-graph-2d"));

export const Route = createFileRoute("/memory")({
  head: () => ({
    meta: [
      { title: "Memoria — Motor Agéntico" },
      {
        name: "description",
        content: "Grafo interactivo de archivos CLAUDE.md, decisiones y memoria compartida.",
      },
    ],
  }),
  component: MemoryPage,
});

const BASE_SOURCES = ["obsidian", "claude"] as const;
const PINECONE_SOURCES = ["obsidian", "claude", "pinecone"] as const;
type SourceId = "obsidian" | "claude" | "pinecone";

// "3h ago" / "12d ago" del aggregator → ¿edición dentro de los últimos 7
// días? null = timestamp ausente o no parseable (actividad no computable).
function within7d(s: unknown): boolean | null {
  if (typeof s !== "string" || !s) return null;
  if (/just now|ahora/i.test(s)) return true;
  const m = /(\d+)\s*([mhd])\b/i.exec(s);
  if (!m) return null;
  return m[2].toLowerCase() === "d" ? parseInt(m[1], 10) <= 7 : true;
}

function MemoryPage() {
  const [selected, setSelected] = useState<MemNode | null>(null);
  const liveData = useLiveData();
  const ld = liveData as any;
  const hasPinecone =
    (ld?.memory?.stats?.pineconeIndexes ?? 0) > 0 ||
    ld?.detection?.memoryStores?.pinecone?.hasKey === true;
  const ALL_SOURCES = hasPinecone ? PINECONE_SOURCES : BASE_SOURCES;
  // Multi-select real (no radio). Set vacío = grafo solo-hub.
  const [activeSet, setActiveSet] = useState<Set<SourceId>>(() => new Set<SourceId>(ALL_SOURCES));
  const loading = ld?.__loading === true;
  // Mock SOLO cuando lo cargado es el archivo de ejemplo — nunca durante el
  // primer fetch (mismo patrón isExampleData del grafo; evita el flash de
  // eventos/conflicts mock sin badge DATOS DEMO).
  const isDemo = ld?.isExample === true && !loading;
  // Solo totales REALES del aggregator. Sin data real → 0 honesto (gate
  // iter 42: jamás el conteo mock de workspaces en un install fresco).
  const totalFiles =
    Number.isFinite(ld?.memory?.stats?.totalFiles) && ld.memory.stats.totalFiles > 0
      ? ld.memory.stats.totalFiles
      : 0;
  const totalWorkspaces =
    Number.isFinite(ld?.memory?.stats?.totalWorkspaces) && ld.memory.stats.totalWorkspaces > 0
      ? ld.memory.stats.totalWorkspaces
      : 0;
  const vectorIndexCount = Number.isFinite(ld?.memory?.stats?.pineconeIndexes)
    ? ld.memory.stats.pineconeIndexes
    : 0;
  const totalVectors = Number.isFinite(ld?.memory?.stats?.totalVectors)
    ? ld.memory.stats.totalVectors
    : 0;

  const allOn = ALL_SOURCES.every((s) => activeSet.has(s));
  const matchesActive = (sourceTag: string | undefined, kind?: string) => {
    if (allOn) return true;
    if (activeSet.size === 0) return false;
    if (kind === "vector_store" && activeSet.has("pinecone")) return true;
    if (sourceTag === "pinecone" && activeSet.has("pinecone")) return true;
    if (sourceTag === "obsidian" && activeSet.has("obsidian")) return true;
    if (sourceTag === "claude" && activeSet.has("claude")) return true;
    return false;
  };

  const toggleSource = (id: SourceId | "all") => {
    setActiveSet((prev) => {
      // "Todas" hace snap a todo encendido (idempotente si ya estaba).
      if (id === "all") return new Set(ALL_SOURCES);
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // El grafo recibe un solo string (protocolo v1):
  //   3 activas → "all" · 1 → ese id · 0 o 2 → "multi:a,b" (unión; vacío = hub)
  const graphFilter = (() => {
    if (allOn) return "all";
    if (activeSet.size === 1) return [...activeSet][0];
    return `multi:${[...activeSet].sort().join(",")}`;
  })();

  // Eventos reales del aggregator. El feed mock existe SOLO en modo demo;
  // un install real sin eventos muestra el empty-state honesto del panel.
  const realEvents: typeof memoryEvents = Array.isArray(ld?.memory?.events) ? ld.memory.events : [];
  const sourceEvents: typeof memoryEvents =
    realEvents.length > 0 ? realEvents : isDemo ? memoryEvents : [];

  const visibleEvents = useMemo(() => {
    if (allOn) return sourceEvents;
    const filtered = sourceEvents.filter((e: any) => matchesActive(e.source));
    // Fallback deliberado: si el filtro vacía la lista, mejor mostrar todos
    // los eventos que un panel vacío con data existente.
    return filtered.length ? filtered : sourceEvents;
  }, [activeSet, sourceEvents]);

  // Stale + missing — SOLO output real del aggregator (nunca filas mock
  // para un usuario real sin archivos obsoletos).
  const staleList: { name: string; updated: string }[] =
    Array.isArray(ld?.memory?.staleFiles) && ld.memory.staleFiles.length > 0
      ? ld.memory.staleFiles.map((f: any) => ({ name: f.name, updated: f.updated ?? "—" }))
      : [];
  const missingList: string[] =
    Array.isArray(ld?.memory?.missing) && ld.memory.missing.length > 0 ? ld.memory.missing : [];
  // Conteos de stats para cuando el aggregator reporta totales pero todavía
  // no emite el detalle (back-compat con live-data.json viejo).
  const staleCount = Number.isFinite(ld?.memory?.stats?.stale) ? ld.memory.stats.stale : 0;
  const missingCount = Number.isFinite(ld?.memory?.stats?.missing) ? ld.memory.stats.missing : 0;
  // El aggregator aún no emite conflicts — mock solo en demo.
  const conflictsList = isDemo ? memorySignals.conflicts : [];

  // Métricas reactivas al filtro de fuentes. Stats del aggregator = ÚNICA
  // fuente; sin data real → 0 (coherente con el resto de la capa).
  const tiles = useMemo(() => {
    const memNodes = liveData?.memory?.nodes ?? [];
    const stats = liveData?.memory?.stats ?? {};
    const liveActive = Number.isFinite(stats?.activeLast7d) ? stats.activeLast7d : 0;
    const liveActivated = Number.isFinite(stats?.activatedLast7d) ? stats.activatedLast7d : 0;
    const liveMissing = Number.isFinite(stats?.missing) ? stats.missing : 0;
    // Fuentes emitidas por el aggregator (sourceList o sources según versión);
    // sin lista → "—" honesto, no un número inventado.
    const sourcesCount: number | string = Array.isArray(ld?.memory?.sourceList)
      ? ld.memory.sourceList.length
      : Array.isArray(ld?.memory?.sources)
        ? ld.memory.sources.length
        : "—";

    if (allOn) {
      return {
        active: liveActive,
        activated: liveActivated,
        sources: sourcesCount,
        missing: liveMissing,
      };
    }

    // Con filtro de fuente, la etiqueta "Activas · 7d" tiene que seguir
    // significando eso: archivos filtrados con edición REAL dentro de la
    // ventana (updated del aggregator, derivado de mtime). Si ningún archivo
    // trae timestamp parseable → "—" honesto; jamás el total de la fuente
    // bajo una etiqueta de actividad. "Activadas · 7d" (activatedLast7d) es
    // una stat global sin desglose por fuente → "—" con filtro activo.
    const filtered = memNodes.filter((n: any) => matchesActive(n.source, n.kind));
    const files = filtered.filter((n: any) => n.kind === "file" || n.kind === "vector_store");
    const dated = files
      .map((n: any) => within7d(n.updated))
      .filter((v: boolean | null) => v !== null);
    const active7d = dated.filter((v: boolean | null) => v === true).length;
    return {
      active: files.length === 0 ? 0 : dated.length > 0 ? active7d : "—",
      activated: "—" as const,
      sources: sourcesCount,
      missing: activeSet.has("claude") ? liveMissing : 0,
    };
  }, [activeSet, liveData]);

  const subtitleCounts = [
    `${totalWorkspaces} workspaces`,
    `${totalFiles} archivos`,
    ...(vectorIndexCount > 0 ? [`${vectorIndexCount} índices vectoriales`] : []),
  ].join(" · ");

  const center = (
    <div className="relative flex w-full flex-col self-stretch">
      {/* Título + conteos reales gated + pills de fuente (overlay superior) */}
      <div className="pointer-events-none absolute top-2 left-1/2 z-[8] w-full max-w-[640px] -translate-x-1/2 px-3 text-center">
        <div className="font-display text-[14px] font-bold tracking-[0.15em] text-gold">
          GRAFO DE MEMORIA
          {isDemo && !loading && (
            <span
              title="Datos de demo incluidos en el repo. Corre `bun run aggregate` para poblar con tu actividad real."
              className="pointer-events-auto ml-2 inline-block rounded-full border px-1.5 py-0.5 align-middle font-mono text-[9px] font-semibold tracking-[0.18em]"
              style={{
                background: "color-mix(in oklab, var(--gold) 12%, transparent)",
                borderColor: "color-mix(in oklab, var(--gold) 30%, transparent)",
                color: "var(--gold)",
              }}
            >
              DATOS DEMO
            </span>
          )}
        </div>
        <div className="mt-0.5 font-mono text-[10px] tracking-wider text-muted-foreground">
          {subtitleCounts}
          {/* Las instrucciones de mouse solo en md+ (en móvil pisan el grafo
              y hover/drag no aplican igual) */}
          <span className="hidden md:inline">
            {" "}
            · arrastra para rotar e inclinar · hover para inspeccionar · clic abre el detalle
          </span>
        </div>
        <div className="pointer-events-auto mt-2 flex flex-wrap justify-center gap-1.5">
          <SourceFilter activeSet={activeSet} allOn={allOn} onToggle={toggleSource} />
        </div>
      </div>

      <div className="min-h-0 flex-1 pt-1">
        <Suspense fallback={<MemoryGraphLoader height={480} />}>
          <MemoryGraph2D onSelect={setSelected} sourceFilter={graphFilter} />
        </Suspense>
      </div>

      {selected && <Inspector node={selected} onClose={() => setSelected(null)} />}
    </div>
  );

  const detail = (
    <>
      <DHead icon="✦">salud de memoria</DHead>
      <DSub>
        Obsidian · Claude local{hasPinecone ? " · Pinecone" : ""} — reactiva al filtro de fuentes
      </DSub>

      <Metric
        k="Archivos"
        v={totalFiles}
        title="Archivos de memoria indexados por el aggregator en todas tus fuentes."
      />
      <Metric
        k="Obsoletas"
        v={staleCount}
        tone="orange"
        title="Archivos sin ediciones recientes — memoria que puede estar desactualizada."
      />
      <Metric
        k="Faltantes"
        v={tiles.missing}
        tone="pink"
        title="Carpetas sin índice — áreas no catalogadas de tu conocimiento."
      />
      {hasPinecone && (
        <Metric
          k="Vectores"
          v={totalVectors.toLocaleString("es")}
          title="Vectores totales en tus índices de Pinecone."
        />
      )}
      <Metric
        k="Activas · 7d"
        v={tiles.active}
        tone="green"
        title="Archivos en los que trabajaste esta semana — tu memoria de trabajo en vivo."
      />
      <Metric
        k="Activadas · 7d"
        v={tiles.activated}
        title="Cuántas veces tus memorias se han metido a una sesión. Las más activadas son las que hacen trabajo real."
      />
      <Metric
        k="Fuentes"
        v={tiles.sources}
        title="Fuentes de memoria que alimentan esta vista. Las puedes alternar sobre el grafo."
      />

      {/* Actividad reciente — eventos reales (mock solo en demo) */}
      <HudCard accent="green" interactive={false} className="mt-5">
        <HudTag color="var(--ok)">Actividad reciente</HudTag>
        <ul className="mt-1.5">
          {visibleEvents.slice(0, 8).map((e, i) => (
            <EventRow key={e.id ?? `event-${i}`} event={e} />
          ))}
          {visibleEvents.length === 0 && (
            <li className="py-2 font-mono text-[11px] text-muted-foreground">
              Aún no hay actividad registrada — corre{" "}
              <span className="text-gold-hi">bun run aggregate</span> después de usar Claude Code.
            </li>
          )}
        </ul>
      </HudCard>

      {/* Obsoletas — SOLO detalle real del aggregator */}
      <HudCard accent="orange" interactive={false} className="mt-3">
        <HudTag color="var(--hud-orange)">Obsoletas</HudTag>
        <ul className="mt-1.5">
          {staleList.map((m) => (
            <Row
              key={m.name}
              left={m.name}
              right={
                m.updated === "—"
                  ? "—"
                  : String(m.updated)
                      .replace(/^just now$/i, "ahora mismo")
                      .replace(/ AGO$/i, "")
                      .replace(/^(?!HACE |AHORA )/i, "HACE ")
              }
              tone="orange"
            />
          ))}
          {/* Footer honesto de truncamiento: el aggregator solo emite una
              muestra de staleFiles — sin esto la lista parece exhaustiva
              junto al contador del tile. Ambos números son reales. */}
          {staleList.length > 0 && staleCount > staleList.length && (
            <li className="py-2 font-mono text-[10px] text-muted-foreground">
              Mostrando {staleList.length} de {staleCount} — el detalle completo llega con el
              próximo escaneo
            </li>
          )}
          {staleList.length === 0 && (
            <li className="py-2 font-mono text-[11px] text-muted-foreground">
              {staleCount > 0
                ? `${staleCount} obsoleta${staleCount === 1 ? "" : "s"} — vuelve a correr bun run aggregate para el detalle`
                : "Nada obsoleto"}
            </li>
          )}
        </ul>
      </HudCard>

      {/* Faltantes — señal accionable clave del real-frío */}
      <HudCard accent="pink" interactive={false} className="mt-3">
        <HudTag color="var(--hud-pink)">Faltantes</HudTag>
        <ul className="mt-1.5">
          {missingList.map((m) => (
            <Row key={`missing:${m}`} left={m} right="faltante" tone="pink" />
          ))}
          {conflictsList.map((c) => (
            <Row key={`conflict:${c}`} left={c} right="conflicto" tone="pink" />
          ))}
          {missingList.length === 0 && conflictsList.length === 0 && (
            <li className="py-2 font-mono text-[11px] text-muted-foreground">
              {missingCount > 0
                ? `${missingCount} faltante${missingCount === 1 ? "" : "s"} — vuelve a correr bun run aggregate para el detalle`
                : "Nada faltante"}
            </li>
          )}
        </ul>
      </HudCard>

      <VectorIndexes />
    </>
  );

  return <StageLayout centerLabel="Grafo de memoria" center={center} detail={detail} />;
}

/* ------------------------------------------- Índices vectoriales (§23) */

// Sección mudada del home v1 (mapa-index-home sección 23): tiles de
// ld.knowledgeStores, oculta por completo cuando la lista está vacía.
function VectorIndexes() {
  const ld = useLiveData() as any;
  type KnowledgeStoreTileData = {
    kind?: string;
    slug: string;
    title: string;
    detail: string;
    brand?: string;
    color?: string;
    name?: string;
  };
  const liveKnowledgeStores = ld?.knowledgeStores;
  const knowledgeStores: KnowledgeStoreTileData[] = Array.isArray(liveKnowledgeStores)
    ? liveKnowledgeStores.map((k: any) => ({
        ...k,
        name: k.name ?? (k.kind === "pinecone" ? "Pinecone" : (k.kind ?? "Vector store")),
        brand: k.brand ?? "FFFFFF",
        color: k.color ?? "1F1F1F",
      }))
    : [];
  if (knowledgeStores.length === 0) return null;
  return (
    <div className="mt-6">
      <DHead icon="⬢">índices vectoriales</DHead>
      <DSub>
        Bases vectoriales donde tu IA busca información — cada una alimenta el grafo y entra al
        Sueño nocturno.
      </DSub>
      {knowledgeStores.map((k) => (
        <HudCard key={k.title} accent="blue" className="mb-2.5">
          <div className="flex items-start gap-3">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
              style={{
                background: `#${k.brand}1a`,
                boxShadow: `inset 0 0 0 1px #${k.brand}40`,
              }}
            >
              <img
                src={`https://cdn.simpleicons.org/${k.slug}/FFFFFF`}
                alt={k.name ?? k.title}
                className="h-4.5 w-4.5 object-contain"
                loading="lazy"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = "none";
                }}
              />
            </div>
            <div className="min-w-0">
              <HudTag>{k.name ?? k.title}</HudTag>
              <div className="truncate text-sm font-semibold">{k.title}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">{k.detail}</div>
            </div>
          </div>
        </HudCard>
      ))}
    </div>
  );
}

/* -------------------------------------------------- pills de fuentes */

function SourceFilter({
  activeSet,
  allOn,
  onToggle,
}: {
  activeSet: Set<SourceId>;
  allOn: boolean;
  onToggle: (id: SourceId | "all") => void;
}) {
  const liveData = useLiveData();
  const pineconeCount = liveData?.memory?.stats?.pineconeIndexes ?? 0;
  type Pill = {
    id: SourceId | "all";
    label: string;
    sub?: string;
    logo?: string;
    /** Renderiza el icono como silueta vía mask-image (SVGs monocromos) */
    mask?: boolean;
    color: string;
    tooltip: string;
  };
  const pills: Pill[] = [
    { id: "all", label: "Todas", color: "#9aa3b0", tooltip: "Mostrar todas las capas de memoria" },
    {
      id: "obsidian",
      label: "Obsidian",
      logo: obsidianLogoSvg,
      color: "#7c3aed",
      tooltip: "Notas markdown de tu vault de Obsidian",
    },
    {
      id: "claude",
      label: "Claude local",
      logo: claudeLogoPng,
      color: "#FF7A3D",
      tooltip: "MEMORY.md, CLAUDE.md y decisiones en tus workspaces",
    },
    // Pill Pinecone solo si el aggregator detectó índices o la API key —
    // no inventar la fuente.
    ...(liveData?.memory?.stats?.pineconeIndexes > 0 ||
    liveData?.detection?.memoryStores?.pinecone?.hasKey
      ? [
          {
            id: "pinecone" as const,
            label: "Pinecone",
            sub: pineconeCount ? `${pineconeCount} índices` : undefined,
            logo: pineconeIconSvg,
            mask: true,
            color: "#22D3EE",
            tooltip:
              "Índices vectoriales — cada colección de Pinecone alimenta esta fuente de memoria",
          },
        ]
      : []),
  ];

  return (
    <>
      {pills.map((p) => {
        const isActive = p.id === "all" ? allOn : activeSet.has(p.id as SourceId);
        return (
          <button
            key={p.id}
            onClick={() => onToggle(p.id)}
            title={p.tooltip}
            className={`inline-flex items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-1 font-mono text-[10px] tracking-wider backdrop-blur transition-all ${
              isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
            style={{
              background: isActive
                ? "color-mix(in oklab, var(--gold) 8%, rgba(5,5,5,0.6))"
                : "rgba(5,5,5,0.55)",
              borderColor: isActive ? `${p.color}88` : "var(--line)",
              boxShadow: isActive ? `0 0 12px -4px ${p.color}` : undefined,
            }}
          >
            <span
              className="grid h-5 w-5 shrink-0 place-items-center rounded-full"
              style={{ background: `${p.color}1f`, boxShadow: `inset 0 0 0 1px ${p.color}55` }}
            >
              {p.id === "all" ? (
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />
              ) : p.mask && p.logo ? (
                <span
                  aria-hidden
                  className="h-3 w-3"
                  style={{
                    background: p.color,
                    WebkitMaskImage: `url(${p.logo})`,
                    maskImage: `url(${p.logo})`,
                    WebkitMaskSize: "contain",
                    maskSize: "contain",
                    WebkitMaskRepeat: "no-repeat",
                    maskRepeat: "no-repeat",
                    WebkitMaskPosition: "center",
                    maskPosition: "center",
                  }}
                />
              ) : (
                <img src={p.logo} alt="" className="h-3 w-3 object-contain" loading="lazy" />
              )}
            </span>
            {p.label}
            {p.sub && (
              <span className="text-[9px] text-muted-foreground tabular-nums">{p.sub}</span>
            )}
          </button>
        );
      })}
    </>
  );
}

/* -------------------------------------------------------- filas y feed */

const EVENT_TYPE_ES: Record<string, string> = {
  edit: "edit",
  vectorize: "vector",
  recall: "recall",
};

function EventRow({ event: e }: { event: (typeof memoryEvents)[number] }) {
  const Icon = e.type === "edit" ? Pencil : e.type === "vectorize" ? Cloud : Search;
  const color =
    e.type === "edit"
      ? "var(--ok)"
      : e.type === "vectorize"
        ? "var(--hud-violet)"
        : "var(--gold-hi)";
  return (
    <li
      className="flex items-center justify-between gap-3 border-b py-1.5 text-xs last:border-b-0"
      style={{ borderColor: "var(--line)" }}
    >
      <div className="flex min-w-0 items-center gap-2">
        <Icon className="h-3 w-3 shrink-0" style={{ color }} />
        <span className="w-12 shrink-0 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
          {EVENT_TYPE_ES[e.type] ?? e.type}
        </span>
        <span className="truncate font-mono text-[11px] text-foreground/90">
          {e.target}
          {e.destination && <span className="text-muted-foreground"> → {e.destination}</span>}
        </span>
      </div>
      {/* Timestamps del aggregator vienen en EN — traducir en display */}
      <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
        {e.time
          .replace(/^just now$/i, "ahora mismo")
          .replace(/ ago$/, "")
          .replace(/^(?!hace |ahora )/, "hace ")}
        {e.meta?.hits ? ` · ${e.meta.hits} hits` : ""}
      </span>
    </li>
  );
}

function Row({ left, right, tone }: { left: string; right?: string; tone?: "orange" | "pink" }) {
  const c =
    tone === "orange"
      ? "var(--hud-orange)"
      : tone === "pink"
        ? "var(--hud-pink)"
        : "var(--muted-foreground)";
  return (
    <li
      className="flex items-center justify-between gap-3 border-b py-1.5 text-xs last:border-b-0"
      style={{ borderColor: "var(--line)" }}
    >
      <span className="truncate font-mono text-[11px] text-foreground/90">{left}</span>
      {right && (
        <span
          className="shrink-0 font-mono text-[9px] uppercase tracking-wider"
          style={{ color: c }}
        >
          {right}
        </span>
      )}
    </li>
  );
}

/* ------------------------------------------------------------ Inspector */

const INSPECTOR_KIND_ES: Record<string, string> = {
  hub: "Núcleo compartido",
  workspace: "Memoria del workspace",
  vector_store: "Índice Pinecone",
  file: "Nota",
  decision: "Decisión",
  session: "Sesión",
  skill: "Skill",
};

function Inspector({ node, onClose }: { node: MemNode; onClose: () => void }) {
  const ld = useLiveData() as any;
  const isDemo = ld?.isExample === true;
  // El lookup en workspaces mock solo aplica en demo; con data real las notas
  // salen de los nodos file del propio grafo del aggregator.
  const ws = isDemo && node.workspaceId ? workspaces.find((w) => w.id === node.workspaceId) : null;
  const liveFiles: { name: string; size?: string; updated?: string }[] =
    node.kind === "workspace" && node.workspaceId
      ? (Array.isArray(ld?.memory?.nodes) ? ld.memory.nodes : []).filter(
          (n: any) => n.kind === "file" && n.workspaceId === node.workspaceId,
        )
      : [];
  const noteList = liveFiles.length ? liveFiles : (ws?.memoryFiles ?? []);
  const agoTxt = (s?: string | null) =>
    s && s !== "—"
      ? String(s)
          .replace(/^just now$/i, "ahora mismo")
          .replace(/ ago$/i, "")
          .replace(/^(?!hace |ahora )/i, "hace ")
      : "—";
  const wsPath = node.path ?? ws?.path;
  const hubWs = Number.isFinite(ld?.memory?.stats?.totalWorkspaces)
    ? ld.memory.stats.totalWorkspaces
    : 0;
  const hubIdx = Number.isFinite(ld?.memory?.stats?.pineconeIndexes)
    ? ld.memory.stats.pineconeIndexes
    : 0;
  const hubScope = [
    ...(hubWs > 0 ? [`${hubWs} workspaces`] : []),
    ...(hubIdx > 0 ? [`${hubIdx} índices Pinecone`] : []),
  ].join(" y ");
  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-background/60 backdrop-blur-sm md:items-center"
      onClick={onClose}
    >
      <div
        className="animate-scale-in j-card-corner relative m-0 w-full overflow-hidden rounded-t-2xl border bg-card shadow-2xl md:m-6 md:max-w-lg md:rounded-2xl"
        style={{ borderColor: "color-mix(in oklab, var(--gold) 25%, transparent)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-start justify-between border-b p-5"
          style={{ borderColor: "var(--line)" }}
        >
          <div>
            <HudTag>{INSPECTOR_KIND_ES[node.kind] ?? node.kind}</HudTag>
            {/* El name del hub viene en EN del JSON — traducir en display,
                espejando la traducción del tooltip del grafo. */}
            <div className="mt-1 text-base font-semibold tracking-tight">
              {node.kind === "hub" ? "Núcleo de memoria" : node.name}
            </div>
            {node.kind === "workspace" && (
              <div className="mt-0.5 text-xs text-muted-foreground">
                {noteList.length} nota{noteList.length === 1 ? "" : "s"} · última edición{" "}
                {agoTxt(noteList[0]?.updated ?? node.updated)}
              </div>
            )}
            {(node.kind === "file" || node.kind === "decision") && (
              <div className="mt-0.5 text-xs text-muted-foreground">
                {node.size ?? "—"} · última edición {agoTxt(node.updated)}
              </div>
            )}
            {node.kind === "vector_store" && (
              <div className="mt-0.5 text-xs text-muted-foreground">
                {node.vectorCount?.toLocaleString("es") ?? "—"} vectores ·{" "}
                {Array.isArray(node.namespaces) ? node.namespaces.length : (node.namespaces ?? "—")}{" "}
                namespaces
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {node.kind === "file" && node.preview && (
          <div className="border-b px-5 py-4" style={{ borderColor: "var(--line)" }}>
            <HudTag>Vista previa</HudTag>
            <p className="mt-1.5 text-sm leading-relaxed text-foreground/80 italic">
              "{node.preview}"
            </p>
          </div>
        )}

        {/* Las decisiones reales traen su texto completo en meta */}
        {node.kind === "decision" && node.meta && node.meta !== "decision" && (
          <div className="border-b px-5 py-4" style={{ borderColor: "var(--line)" }}>
            <HudTag>Decisión registrada</HudTag>
            <p className="mt-1.5 text-sm leading-relaxed text-foreground/80 italic">
              "{node.meta}"
            </p>
          </div>
        )}

        {node.kind === "vector_store" && (
          <div className="space-y-3 p-5">
            <HudTag>Detalles del índice</HudTag>
            <ul className="space-y-1.5 text-xs">
              <li className="flex justify-between">
                <span className="text-muted-foreground">Embedding</span>
                <span className="font-mono text-foreground/90">
                  Pinecone · {node.dimension && node.dimension > 0 ? `${node.dimension}-dim ` : ""}cosine
                </span>
              </li>
              <li className="flex justify-between">
                <span className="text-muted-foreground">Namespaces</span>
                <span className="tabular-nums">
                  {Array.isArray(node.namespaces)
                    ? node.namespaces.length
                    : (node.namespaces ?? "—")}
                </span>
              </li>
              <li className="flex justify-between">
                <span className="text-muted-foreground">Vectores totales</span>
                <span className="tabular-nums">
                  {node.vectorCount?.toLocaleString("es") ?? "—"}
                </span>
              </li>
            </ul>
            {Array.isArray(node.namespaces) && node.namespaces.length > 0 && (
              <div className="mt-3 border-t pt-3" style={{ borderColor: "var(--line)" }}>
                <HudTag>Desglose por namespace</HudTag>
                <ul className="mt-2 space-y-1">
                  {node.namespaces.map((ns: any) => (
                    <li key={ns.name} className="flex justify-between text-xs">
                      <span className="font-mono text-foreground/90">{ns.name}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {ns.vectorCount?.toLocaleString?.("es")} vectores
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {node.kind === "workspace" && (
          <div className="space-y-3 p-5">
            <HudTag>Notas</HudTag>
            {noteList.length > 0 ? (
              <ul className="space-y-1.5">
                {noteList.map((f, i) => (
                  <li key={`${f.name}:${i}`} className="flex items-center justify-between text-xs">
                    <span className="font-mono text-foreground/90">{f.name}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {f.size ?? "—"} · {agoTxt(f.updated)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">
                Sin archivos indexados en este workspace.
              </p>
            )}
            {(node.status === "missing" || node.noIndex) && (
              <div
                className="border-t pt-2 text-xs"
                style={{ borderColor: "var(--line)", color: "var(--hud-orange)" }}
              >
                Sugerencia: agrega un MEMORY.md para que este workspace sea descubrible.
              </div>
            )}
            {wsPath && (
              <div
                className="border-t pt-2 text-xs text-muted-foreground"
                style={{ borderColor: "var(--line)" }}
              >
                Ruta: <span className="font-mono text-foreground/80">{wsPath}</span>
              </div>
            )}
          </div>
        )}

        {node.kind === "hub" && (
          <div className="p-5 text-sm text-muted-foreground">
            El índice compartido agrega CLAUDE.md, decisiones y resúmenes de sesión
            {hubScope ? ` a través de ${hubScope}` : ""}.
          </div>
        )}
      </div>
    </div>
  );
}
