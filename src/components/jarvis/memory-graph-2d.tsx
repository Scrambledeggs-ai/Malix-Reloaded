/*
 * MemoryGraph2D — grafo de memoria canvas 2.5D determinista.
 *
 * Reemplaza al MemoryGraph3D (three.js + react-force-graph-3d, −3.6MB de
 * bundle y el lag del TODO). Portado del prototipo JARVIS
 * (design-handoff-jarvis/motor-agentico-v2-jarvis.html líneas 393-457):
 * dos planos wireframe en isométrica (dorado arriba / verde abajo), nube de
 * nodos entre ambos, dígitos 0-9 y "+" como textura decorativa, proyección
 * yaw+tilt con clamp, painter's algorithm, hover→adyacencia dorada + freno
 * de rotación, drag multi-eje→horizontal rota el yaw y vertical inclina el
 * tilt (clampeado 0.15..1.35 rad para que los planos jamás se volteen).
 * SIN shadowBlur (halos con arcos baratos).
 *
 * Contratos que este archivo honra (mapa-memory.md):
 *  - export type MemNode con la MISMA shape v1 — memory.tsx la importa y el
 *    Inspector depende de ella.
 *  - prop `embedded` (home): sin barra de controles, sin wheel-zoom.
 *  - protocolo sourceFilter: "all" | id | "multi:a,b" (set vacío = solo hub;
 *    pinecone matchea kind vector_store O source pinecone; hub SIEMPRE visible).
 *  - onSelect(MemNode) → abre el Inspector en /memory (no-op en home).
 *  - wheel-zoom SOLO con Ctrl/Meta — el canvas jamás secuestra el scroll.
 *  - gates iter 42: data real TAL CUAL sin nodos fabricados; real-frío = hub
 *    + empty state con el comando exacto; demo mock SOLO con isExample &&
 *    !__loading (sin flash durante el primer fetch).
 *  - posiciones DETERMINISTAS por hash del node.id (estables entre reloads,
 *    no dependen del orden del array); nada de Math.random() en render.
 *  - colores por kind/status client-side con J.* — se IGNORA node.color
 *    (viene horneado en verde v1 desde el aggregator, que no se toca).
 *  - capas como TAGS on/off (los modos Macro/Medio/Micro/Total del
 *    prototipo confundían): "Nombres" prende los labels
 *    reales de workspace y "Conexiones" prende las aristas — solo alternan
 *    RENDER, jamás fabrican nodos con data real.
 *  - un solo rAF, pausa con document.hidden, prefers-reduced-motion congela
 *    la auto-rotación, DPR cap 2.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Zap } from "lucide-react";
import { J, prefersReducedMotion } from "@/components/jarvis/palette";
import { useLiveData } from "@/lib/use-live-data";
import {
  workspaces as mockWorkspaces,
  skills as mockSkills,
  memorySources as mockMemorySources,
} from "@/lib/mock-data";

/* ---------------------------------------------------------------- tipos */

export interface MemNode {
  id: string;
  name: string;
  kind: "hub" | "workspace" | "file" | "decision" | "session" | "skill" | "vector_store";
  workspaceId?: string;
  size?: string;
  updated?: string;
  status?: "healthy" | "stale" | "missing";
  freshness?: number;
  noIndex?: boolean;
  meta?: string;
  source?: string;
  path?: string;
  preview?: string;
  vectorCount?: number;
  namespaces?: number | Array<{ name: string; vectorCount: number }>;
  dimension?: number;
  val: number;
  color: string;
}

interface MemLink {
  source: string;
  target: string;
  kind: "core" | "file" | "decision" | "session" | "skill" | "cross";
}

/* ------------------------------------------------------------- helpers */

// "0m ago" → "hace 0m"; "just now" → "ahora mismo". El aggregator emite sus
// timestamps en inglés por back-compat (scripts/aggregate.ts humanAgo) —
// TODO sitio de display debe traducir antes de renderizar.
export function agoEs(s: string | undefined | null): string {
  if (!s || s === "—") return "—";
  if (/^never$/i.test(s)) return "nunca";
  return s
    .replace(/^just now$/i, "ahora mismo")
    .replace(/ ago$/, "")
    .replace(/^(?!hace |ahora )/, "hace ");
}

// "3h ago" / "12d ago" → minutos (para comparar recencia entre archivos);
// null si no es parseable ("never", "—", formato desconocido).
function agoMinutes(s: string | undefined | null): number | null {
  if (!s) return null;
  if (/just now|ahora/i.test(s)) return 0;
  const m = /(\d+)\s*([mhd])\b/i.exec(s);
  if (!m) return null;
  const v = parseInt(m[1], 10);
  const u = m[2].toLowerCase();
  return u === "m" ? v : u === "h" ? v * 60 : v * 1440;
}

// "10h ago" / "3d ago" → ¿dentro de los últimos 7 días?
function withinLast7d(time: string | undefined | null): boolean {
  if (!time) return false;
  if (/just now|ahora/i.test(time)) return true;
  const m = /(\d+)\s*([mhd])\b/i.exec(time);
  if (!m) return false;
  return m[2].toLowerCase() === "d" ? parseInt(m[1], 10) <= 7 : true;
}

// El grafo demo solo se construye cuando lo que cargó es el archivo de
// ejemplo (no mientras el primer fetch sigue en vuelo — evita el flash).
function isExampleData(liveData?: any): boolean {
  return liveData?.isExample === true && !liveData?.__loading;
}

// Hash FNV-1a → [0,1). Determinista por string: las posiciones de los nodos
// son estables entre reloads y no dependen del orden del array del aggregator.
function hash32(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function h01(s: string): number {
  return hash32(s) / 4294967296;
}

// LCG determinista — SOLO para la textura decorativa (dígitos/"+"), que no
// afirma datos. Los nodos reales usan hash del id, no esta secuencia.
function srand(s: number) {
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Color client-side por kind/status. NO se confía en node.color (horneado
// con la paleta verde v1 por el aggregator). Status manda sobre kind.
function colorFor(n: MemNode): string {
  if (n.kind === "hub") return J.green;
  if (n.kind === "vector_store") return J.violet;
  if (n.status === "missing") return J.pink;
  if (n.status === "stale") return J.orange;
  if (n.kind === "decision") return J.violet;
  if (n.kind === "workspace") return J.cream;
  if (n.kind === "session") return J.blue;
  if (n.kind === "skill") return J.pink;
  if (n.status === "healthy") return J.green;
  return J.gold; // file por defecto
}

function radiusFor(n: MemNode): number {
  switch (n.kind) {
    case "hub":
      return 10;
    case "vector_store":
      return 7.5;
    case "workspace":
      return 6;
    case "skill":
      return 5;
    case "decision":
      return 4.5;
    case "session":
      return 3.5;
    default:
      return 2.8;
  }
}

const KIND_ES: Record<string, string> = {
  hub: "NÚCLEO DE MEMORIA",
  workspace: "WORKSPACE",
  file: "NOTA",
  decision: "DECISIÓN",
  session: "SESIÓN",
  skill: "SKILL",
  vector_store: "ÍNDICE PINECONE",
};

/* -------------------------------------------------- construcción de data */

function hubNode(): MemNode {
  return {
    id: "hub",
    name: "Núcleo de memoria",
    kind: "hub",
    val: 60,
    color: J.green,
    source: "all",
  };
}

// Grafo mock — EXCLUSIVO del modo demo (isExample && !__loading). Versión
// simplificada del builder v1: workspaces + files + decisiones + vector
// stores + skills de mock-data. Con data real jamás se monta.
function buildDemoGraph(): { nodes: MemNode[]; links: MemLink[] } {
  const nodes: MemNode[] = [hubNode()];
  const links: MemLink[] = [];

  const decisions = [
    "use-claude-md-everywhere",
    "skills-as-units",
    "outputs-immutable",
    "memory-wrap-nightly",
  ];
  decisions.forEach((d) => {
    nodes.push({
      id: `dec-${d}`,
      name: d,
      kind: "decision",
      val: 8,
      color: J.violet,
      meta: "decision",
      source: "obsidian",
    });
    links.push({ source: "hub", target: `dec-${d}`, kind: "decision" });
  });

  mockWorkspaces.forEach((w, wi) => {
    const status: MemNode["status"] =
      w.claudeMdStatus === "missing" ? "missing" : w.memoryFreshness < 60 ? "stale" : "healthy";
    const wsSource = wi % 2 === 0 ? "obsidian" : "claude";
    nodes.push({
      id: `ws-${w.id}`,
      name: w.name,
      kind: "workspace",
      workspaceId: w.id,
      status,
      freshness: w.memoryFreshness,
      val: 22,
      color: J.cream,
      source: wsSource,
      updated: w.lastRun,
    });
    links.push({ source: "hub", target: `ws-${w.id}`, kind: "core" });
    w.memoryFiles.slice(0, 5).forEach((f, j) => {
      const id = `f-${w.id}-${j}`;
      nodes.push({
        id,
        name: f.name,
        kind: "file",
        workspaceId: w.id,
        size: f.size,
        updated: f.updated,
        val: 5,
        color: J.gold,
        source: wsSource,
      });
      links.push({ source: `ws-${w.id}`, target: id, kind: "file" });
    });
  });

  mockMemorySources
    .filter((s) => s.kind === "vector")
    .forEach((s) => {
      nodes.push({
        id: `vs-${s.id}`,
        name: s.label,
        kind: "vector_store",
        val: 28,
        color: J.violet,
        source: s.id,
        vectorCount: s.vectorCount,
        namespaces: s.namespaces,
        dimension: s.dimension,
      });
      links.push({ source: "hub", target: `vs-${s.id}`, kind: "core" });
    });

  const topSkills = [...mockSkills].sort((a, b) => b.uses - a.uses).slice(0, 6);
  topSkills.forEach((s, si) => {
    const sid = `sk-${s.name.replace(/\s+/g, "-").toLowerCase()}`;
    nodes.push({
      id: sid,
      name: s.name,
      kind: "skill",
      val: 9,
      color: J.pink,
      meta: `${s.uses} usos`,
    });
    mockWorkspaces.forEach((w, wi) => {
      if ((wi + si) % 3 === 0) links.push({ source: sid, target: `ws-${w.id}`, kind: "skill" });
    });
  });

  // Cruces entre workspaces para textura semántica (demo)
  for (let i = 0; i < mockWorkspaces.length; i++) {
    for (let k = 1; k <= 2; k++) {
      const j = (i + k) % mockWorkspaces.length;
      if (i !== j)
        links.push({
          source: `ws-${mockWorkspaces[i].id}`,
          target: `ws-${mockWorkspaces[j].id}`,
          kind: "cross",
        });
    }
  }
  return { nodes, links };
}

// PRIORIDAD 1: grafo real del aggregator tal cual. PRIORIDAD 2: real-frío =
// solo el núcleo (cero relleno; el overlay de empty state da el comando).
// PRIORIDAD 3: demo (isExample && !__loading) = grafo mock.
function buildGraph(liveData?: any): { nodes: MemNode[]; links: MemLink[] } {
  const liveMemory = liveData?.memory;
  if (liveMemory?.nodes?.length) {
    return {
      nodes: liveMemory.nodes as MemNode[],
      links: (liveMemory.links ?? []) as MemLink[],
    };
  }
  if (!isExampleData(liveData)) return { nodes: [hubNode()], links: [] };
  return buildDemoGraph();
}

// Filtro por fuente (protocolo v1 intacto) + densidad Lite/Total.
//   "all"                      — sin filtro
//   "obsidian"|"claude"|"pinecone" — una categoría
//   "multi:obsidian,pinecone"  — unión; "multi:" (vacío) = solo el hub
function filterGraph(full: { nodes: MemNode[]; links: MemLink[] }, sourceFilter: string) {
  let nodes = full.nodes;
  let links = full.links;
  if (sourceFilter && sourceFilter !== "all") {
    const allowedCats = sourceFilter.startsWith("multi:")
      ? new Set(sourceFilter.slice(6).split(",").filter(Boolean))
      : new Set([sourceFilter]);
    const matches = (n: MemNode): boolean => {
      if (allowedCats.has("pinecone") && (n.kind === "vector_store" || n.source === "pinecone"))
        return true;
      if (allowedCats.has("obsidian") && n.source === "obsidian") return true;
      if (allowedCats.has("claude") && n.source === "claude") return true;
      return false;
    };
    const allow = new Set<string>(["hub"]); // el hub SIEMPRE visible
    nodes.forEach((n) => {
      if (n.id === "hub") return;
      if (matches(n)) allow.add(n.id);
    });
    nodes = nodes.filter((n) => allow.has(n.id));
    links = links.filter((l) => allow.has(l.source) && allow.has(l.target));
  }
  return { nodes, links };
}

/* --------------------------------------------------------------- escena */

interface Scene {
  nodes: MemNode[];
  pos: [number, number, number][];
  color: string[];
  radius: number[];
  linkIdx: [number, number][];
  /** Orden de dibujo por RELEVANCIA: el slider "Detalle" recorta desde el
      final (primero caen los cross-links, al final la columna vertebral
      hub→workspace). Índices sobre linkIdx, estables entre frames. */
  linkOrder: number[];
  adj: Array<Set<number>>;
}

// Prioridad estructural de un enlace: menor = más relevante (sobrevive con
// Detalle bajo). La espina core y las decisiones son lo relevante que hay
// que conservar; los cruzados son ruido visual prescindible.
const LINK_PRIORITY: Record<MemLink["kind"], number> = {
  core: 0,
  decision: 1,
  file: 2,
  session: 3,
  skill: 4,
  cross: 5,
};

// Layout determinista: hub al centro, workspaces/vector stores en órbita por
// hash del id, decisiones/skills en órbita interior, files agrupados alrededor
// de su workspace. La Y se clampea entre los planos (±0.92).
function layoutScene(data: { nodes: MemNode[]; links: MemLink[] }): Scene {
  const idx = new Map<string, number>();
  data.nodes.forEach((n, i) => idx.set(n.id, i));

  const pos: [number, number, number][] = new Array(data.nodes.length);
  const clampY = (y: number) => Math.max(-0.82, Math.min(0.82, y));

  // Primera pasada: nodos "ancla" (hub, workspaces, vector stores, órbitas)
  data.nodes.forEach((n, i) => {
    if (n.kind === "hub") {
      pos[i] = [0, 0.04, 0];
    } else if (n.kind === "workspace" || n.kind === "vector_store") {
      const a = h01(n.id) * Math.PI * 2;
      const r = 0.52 + h01(n.id + ":r") * 0.42;
      pos[i] = [Math.cos(a) * r, clampY((h01(n.id + ":y") - 0.5) * 1.15), Math.sin(a) * r];
    } else if (n.kind === "decision" || n.kind === "skill") {
      const a = h01(n.id) * Math.PI * 2;
      const r = 0.26 + h01(n.id + ":r") * 0.24;
      pos[i] = [Math.cos(a) * r, clampY((h01(n.id + ":y") - 0.5) * 0.8), Math.sin(a) * r];
    }
  });

  // Segunda pasada: files/sessions alrededor de su workspace (si existe)
  data.nodes.forEach((n, i) => {
    if (pos[i]) return;
    const anchorIdx = n.workspaceId ? idx.get(`ws-${n.workspaceId}`) : undefined;
    const base = anchorIdx != null ? pos[anchorIdx] : undefined;
    const a = h01(n.id) * Math.PI * 2;
    if (base) {
      const r = 0.09 + h01(n.id + ":r") * 0.2;
      pos[i] = [
        base[0] + Math.cos(a) * r,
        clampY(base[1] + (h01(n.id + ":y") - 0.5) * 0.3),
        base[2] + Math.sin(a) * r,
      ];
    } else {
      // sin workspace conocido → órbita media por hash
      const r = 0.4 + h01(n.id + ":r") * 0.5;
      pos[i] = [Math.cos(a) * r, clampY((h01(n.id + ":y") - 0.5) * 1.1), Math.sin(a) * r];
    }
  });

  const linkIdx: [number, number][] = [];
  const linkKinds: MemLink["kind"][] = [];
  const adj: Array<Set<number>> = data.nodes.map(() => new Set());
  for (const l of data.links) {
    const s = idx.get(l.source);
    const t = idx.get(l.target);
    if (s == null || t == null) continue;
    linkIdx.push([s, t]);
    linkKinds.push(l.kind ?? "cross");
    adj[s].add(t);
    adj[t].add(s);
  }

  // Orden de relevancia estable: por prioridad estructural y, dentro de la
  // misma clase, por hash del par (determinista — el recorte del slider no
  // "parpadea" entre renders ni depende del orden del aggregator).
  const linkOrder = linkIdx
    .map((_, i) => i)
    .sort((a, b) => {
      const pa = LINK_PRIORITY[linkKinds[a]] ?? 9;
      const pb = LINK_PRIORITY[linkKinds[b]] ?? 9;
      if (pa !== pb) return pa - pb;
      return (
        hash32(`${linkIdx[a][0]}-${linkIdx[a][1]}`) - hash32(`${linkIdx[b][0]}-${linkIdx[b][1]}`)
      );
    });

  return {
    nodes: data.nodes,
    pos,
    color: data.nodes.map(colorFor),
    radius: data.nodes.map(radiusFor),
    linkIdx,
    linkOrder,
    adj,
  };
}

/* --------------------------------------------- textura decorativa (fija) */

// Marcas "+" flotantes: única textura decorativa que queda (semilla fija →
// idéntica en cada carga). Los dígitos 0-9 del prototipo se ELIMINARON:
// parecían data real cuando eran pura decoración.
const DECOR = (() => {
  const R = srand(20260618);
  const plus: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < 44; i++)
    plus.push({ x: (R() * 2 - 1) * 0.85, y: (R() * 2 - 1) * 0.7, z: (R() * 2 - 1) * 0.85 });
  return { plus };
})();

/* ------------------------------------------------- vistas (solo render) */

// Los modos Macro/Medio/Micro/Total del prototipo confundían — quedan
// reemplazados por dos TAGS
// independientes que se prenden/apagan: "Nombres" (labels reales de
// workspace sobre el grafo) y "Conexiones" (las aristas). La densidad de
// textura decorativa quedó fija en la del viejo Macro (dígitos y "+" al
// 100%, nodeScale 1) y sigue gobernada por el slider Detalle.

/* ------------------------------------------------------------ tooltip */

// Contenido del tooltip por kind — React escapa los strings (los nombres
// vienen de archivos del usuario: mismo requisito XSS que el escape() v1).
function TipContent({
  node,
  wsInfo,
}: {
  node: MemNode;
  wsInfo: Map<string, { count: number; recent?: string }>;
}) {
  let line2 = "";
  let line3 = "";
  if (node.kind === "hub") {
    line2 = "Índice compartido entre todas las capas";
  } else if (node.kind === "workspace") {
    const info = node.workspaceId ? wsInfo.get(node.workspaceId) : undefined;
    const count = info?.count ?? 0;
    // m6: si hay notas pero ninguna con timestamp parseable, se omite el
    // claim de "último edit" en vez de adivinar con la primera del array.
    const recent = info ? info.recent : node.updated;
    line2 = `${count} nota${count === 1 ? "" : "s"}${recent ? ` · último edit ${agoEs(recent)}` : ""}`;
    if (node.path) line3 = node.path;
    else if (node.noIndex) line3 = "Sugerencia: agrega un MEMORY.md";
    else if (node.status === "missing") line3 = "Sin archivos en disco";
  } else if (node.kind === "file") {
    line2 = `${node.size ?? "—"} · último edit ${agoEs(node.updated)}`;
    if (node.path) line3 = node.path;
    else if (node.preview) line3 = `“${node.preview}”`;
  } else if (node.kind === "vector_store") {
    const v = node.vectorCount ? node.vectorCount.toLocaleString("es") : "—";
    const nsCount = Array.isArray(node.namespaces)
      ? node.namespaces.length
      : (node.namespaces ?? "—");
    line2 = `${v} vectores · ${nsCount} namespaces`;
    // Dimensión solo si el aggregator la conoce — sin fallback que parezca dato.
    line3 = node.dimension && node.dimension > 0 ? `Pinecone · ${node.dimension}-dim cosine` : "Pinecone · cosine";
  } else if (node.kind === "decision") {
    line2 = node.meta ? node.meta.slice(0, 110) + (node.meta.length > 110 ? "…" : "") : "";
  } else {
    line2 = node.meta ?? "";
  }
  return (
    <>
      <div className="font-mono text-[9px] tracking-[0.18em] text-muted-foreground">
        {KIND_ES[node.kind] ?? node.kind.toUpperCase()}
      </div>
      <div className="text-[12px] font-semibold" style={{ color: J.cream }}>
        {/* El hub del aggregator viene nombrado en EN — traducir en display */}
        {node.kind === "hub" ? "Núcleo de memoria" : node.name}
      </div>
      {line2 && <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">{line2}</div>}
      {line3 && (
        <div className="mt-0.5 font-mono text-[10px] italic" style={{ color: "#cbc6b8" }}>
          {line3}
        </div>
      )}
    </>
  );
}

/* ---------------------------------------------------------- componente */

export function MemoryGraph2D({
  onSelect,
  embedded = false,
  sourceFilter = "all",
}: {
  onSelect: (node: MemNode) => void;
  embedded?: boolean;
  sourceFilter?: string;
}) {
  const ld = useLiveData();
  // Tags de capas: ambos prendidos por defecto — el grafo
  // completo primero, y cada tag apaga SU capa sin tocar la data.
  const [showNames, setShowNames] = useState(true);
  const [showLinks, setShowLinks] = useState(true);
  const [rotating, setRotating] = useState(true);
  // Detalle: recorta ENLACES por relevancia (no solo alpha) + textura
  // decorativa — 1 = todo, bajo = solo la espina estructural. Reemplaza al
  // par Lite/Total + slider de opacidad (feedback: "que realmente funcione
  // y simplifique"). Default 0.75: primera impresión limpia con grafos
  // densos; el stat "Aristas X de Y" declara el recorte, cero ocultamiento.
  const [detail, setDetail] = useState(0.75);
  // Velocidad del giro automático en su eje (0 = quieto, 1 = normal, 3 = rápido).
  const [speed, setSpeed] = useState(1);
  const [hoverNode, setHoverNode] = useState<MemNode | null>(null);

  const full = useMemo(() => buildGraph(ld), [ld]);
  const data = useMemo(() => filterGraph(full, sourceFilter), [full, sourceFilter]);
  const scene = useMemo(() => layoutScene(data), [data]);
  // Aristas realmente dibujadas con el Detalle actual (para el stat honesto).
  // Con el tag Conexiones apagado el número es 0: el stat declara el estado.
  const drawnLinks = useMemo(
    () =>
      !showLinks
        ? 0
        : detail >= 1
          ? scene.linkIdx.length
          : Math.round(scene.linkIdx.length * detail ** 1.35),
    [scene, detail, showLinks],
  );

  // Conteo de notas por workspace para el tooltip (mismo dato que v1 sacaba
  // filtrando data.nodes en cada hover).
  const wsInfo = useMemo(() => {
    const m = new Map<string, { count: number; recent?: string; recentMin: number }>();
    for (const n of data.nodes) {
      if (n.kind !== "file" || !n.workspaceId) continue;
      const e = m.get(n.workspaceId) ?? {
        count: 0,
        recent: undefined as string | undefined,
        recentMin: Infinity,
      };
      e.count++;
      // m6: quedarse con el edit MÁS RECIENTE del workspace, no con el
      // primer file del array. updated no parseable no compite.
      const mins = agoMinutes(n.updated);
      if (mins !== null && mins < e.recentMin) {
        e.recentMin = mins;
        e.recent = n.updated;
      }
      m.set(n.workspaceId, e);
    }
    return m;
  }, [data]);

  const hasRealGraph = (ld?.memory?.nodes?.length ?? 0) > 0;
  const showEmptyState = !isExampleData(ld) && !hasRealGraph && !ld?.__loading;

  // "Recordados 7d" sale de eventos recall REALES del aggregator; sin
  // eventos no hay número que mostrar (null → el stat no se renderiza).
  const recalled7d = useMemo(() => {
    const events = ld?.memory?.events;
    if (!Array.isArray(events) || events.length === 0) return null;
    return events.filter((e: any) => e.type === "recall" && withinLast7d(e.time)).length;
  }, [ld]);

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  // Estado mutable del draw loop — vive en refs para no recrear el efecto
  // (yaw y tilt persisten al cambiar filtros/vista).
  const stRef = useRef({
    yaw: 0.6,
    // El tilt ya no es constante — el drag
    // vertical lo controla, clampeado para que los planos nunca se volteen
    // ni degenere la proyección. La auto-rotación sigue tocando SOLO el yaw.
    tilt: 0.6,
    zoom: 1,
    dragging: false,
    dragX: 0,
    dragY: 0,
    moved: 0,
    mouseX: 0,
    mouseY: 0,
    mouseIn: false,
    hover: -1,
    lastT: 0,
    // true = hay estado nuevo que dibujar aunque no haya movimiento (resize,
    // toggles, sliders, fin de drag) — el frame loop lo consume y lo apaga.
    dirty: true,
  });
  const namesRef = useRef(showNames);
  namesRef.current = showNames;
  const linksRef = useRef(showLinks);
  linksRef.current = showLinks;
  const rotatingRef = useRef(rotating);
  rotatingRef.current = rotating;
  const detailRef = useRef(detail);
  detailRef.current = detail;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // Con el giro en 0 y sin mouse, el frame loop se salta el dibujo (anti-
  // tiriteo) — cualquier cambio de estado de UI pide UN redraw explícito.
  useEffect(() => {
    stRef.current.dirty = true;
  }, [detail, showNames, showLinks, speed, rotating, scene]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const DPR = Math.min(typeof devicePixelRatio === "number" ? devicePixelRatio : 1, 2);
    const st = stRef.current;
    st.hover = -1;
    setHoverNode(null);
    const reduced = prefersReducedMotion();

    let W = 1;
    let H = 1;
    const resize = () => {
      const r = wrap.getBoundingClientRect();
      W = canvas.width = Math.max(1, Math.round(r.width * DPR));
      H = canvas.height = Math.max(1, Math.round(r.height * DPR));
      canvas.style.width = `${r.width}px`;
      canvas.style.height = `${r.height}px`;
      st.dirty = true;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    // Font quantizado (evita re-rasterizar un font distinto por frame)
    const qf = (s: number) => Math.max(8, Math.round((15 * s * DPR) / 2) * 2);
    const NP: [number, number, number, number][] = [];

    // Hit-test contra las últimas proyecciones (NP se refresca cada frame).
    // Lo usa el hover del draw loop Y el tap en touch (que no tiene hover
    // previo al pointerdown). Radio generoso para nodos chicos.
    const hitTest = (mx: number, my: number): number => {
      let best = -1;
      let hd = 1e18;
      for (let k = 0; k < scene.nodes.length && k < NP.length; k++) {
        const q = NP[k];
        if (!q) continue;
        const rr = Math.max(0.6, DPR * scene.radius[k] * q[3]);
        const hitR = Math.max(11 * DPR, rr * 1.9);
        const dx = q[0] - mx;
        const dy = q[1] - my;
        const d = dx * dx + dy * dy;
        if (d < hitR * hitR && d < hd) {
          hd = d;
          best = k;
        }
      }
      return best;
    };

    const drawFrame = () => {
      const t = performance.now();
      if (!st.lastT) st.lastT = t;
      const dt = Math.min(60, t - st.lastT);
      st.lastT = t;
      // Auto-rotación: velocidad del slider "Giro" (0 = quieta), freno al
      // hover, congelada con reduced-motion o Pausa.
      if (!st.dragging && rotatingRef.current && !reduced) {
        st.yaw += dt * (st.hover >= 0 ? 0.00002 : 0.00017 * speedRef.current);
      }

      const w = W;
      const h = H;
      const cx = w / 2;
      const cy = h / 2;
      const S = Math.min(w, h) * 0.4 * st.zoom;
      const f = 2.7;
      // Tilt variable (drag vertical) — el hit-test de hover/tap usa NP,
      // que se reproyecta con este mismo P cada frame, así que sigue
      // funcionando con cualquier tilt dentro del clamp.
      const tilt = st.tilt;
      const cyw = Math.cos(st.yaw);
      const syw = Math.sin(st.yaw);
      const ctl = Math.cos(tilt);
      const stl = Math.sin(tilt);
      // Proyección yaw+tilt con clamp en el denominador (evita el flip
      // detrás de cámara, igual que el prototipo).
      const P = (x: number, y: number, z: number): [number, number, number, number] => {
        const X = x * cyw - z * syw;
        const Z0 = x * syw + z * cyw;
        const Y2 = y * ctl - Z0 * stl;
        const Z2 = y * stl + Z0 * ctl;
        const sc = f / Math.max(0.1, f + Z2);
        return [cx + X * sc * S, cy - Y2 * sc * S, Z2, sc];
      };

      ctx.clearRect(0, 0, w, h);

      // Dos planos wireframe en isométrica: dorado arriba, verde abajo.
      const gr = (py: number, col: string) => {
        const G = 6;
        const stp = 1.5 / G;
        ctx.strokeStyle = col;
        ctx.lineWidth = DPR * 0.7;
        ctx.globalAlpha = 0.5;
        for (let i = -G; i <= G; i++) {
          const a = P(-1.5, py, i * stp);
          const b = P(1.5, py, i * stp);
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
          const c = P(i * stp, py, -1.5);
          const d = P(i * stp, py, 1.5);
          ctx.beginPath();
          ctx.moveTo(c[0], c[1]);
          ctx.lineTo(d[0], d[1]);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      };
      gr(0.92, J.gold);
      gr(-0.92, J.green);

      // Proyectar nodos. SNAP a pixel de dispositivo (feedback: "cada
      // circulito está vibrando"): las coordenadas sub-pixel cambian el
      // anti-aliasing de los arcos frame a frame durante la rotación lenta y
      // los nodos parecen tiritar. Redondear x/y los deja quietos y nítidos
      // (a DPR 2 el paso es medio pixel CSS — el movimiento sigue fluido).
      NP.length = scene.nodes.length;
      for (let k = 0; k < scene.nodes.length; k++) {
        const p = scene.pos[k];
        const q = P(p[0], p[1], p[2]);
        NP[k] = [Math.round(q[0]), Math.round(q[1]), q[2], q[3]];
      }

      // Hit-test de hover
      const hv = st.mouseIn && !st.dragging ? hitTest(st.mouseX, st.mouseY) : -1;
      if (hv !== st.hover) {
        st.hover = hv;
        setHoverNode(hv >= 0 ? scene.nodes[hv] : null);
      }
      const nb = hv >= 0 ? scene.adj[hv] : null;
      canvas.style.cursor = st.dragging ? "grabbing" : hv >= 0 ? "pointer" : "grab";

      // Enlaces: el Detalle recorta por RELEVANCIA (linkOrder: primero caen
      // los cross-links, la espina core sobrevive hasta el final) — no es un
      // fade de transparencia. La adyacencia del hover se dibuja SIEMPRE
      // (aunque el recorte la haya podado): al inspeccionar un nodo, sus
      // conexiones completas son lo relevante.
      const det = detailRef.current;
      const nDraw =
        det >= 1 ? scene.linkOrder.length : Math.round(scene.linkOrder.length * det ** 1.35);
      const baseAlpha = 0.26 + 0.14 * det;
      for (let oi = 0; oi < scene.linkOrder.length; oi++) {
        const li = scene.linkOrder[oi];
        const [i, j] = scene.linkIdx[li];
        const hot = hv >= 0 && (i === hv || j === hv);
        // Tag "Conexiones" apagado → solo la adyacencia del hover se dibuja
        // (inspeccionar un nodo siempre revela sus enlaces).
        if (!linksRef.current && !hot) continue;
        if (oi >= nDraw && !hot) continue;
        const a = NP[i];
        const b = NP[j];
        if (hot) {
          ctx.strokeStyle = "rgba(255,212,0,.9)";
          ctx.lineWidth = 1.5 * DPR;
        } else {
          // Profundidad: los enlaces lejanos se atenúan (cue 3D barato que
          // separa los planos sin costo de render).
          const depth = Math.min(1.15, Math.max(0.45, (a[3] + b[3]) / 2));
          const alpha = hv >= 0 ? 0.05 : baseAlpha * depth;
          ctx.strokeStyle = `rgba(245,179,1,${alpha.toFixed(3)})`;
          ctx.lineWidth = 0.5 * DPR;
        }
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }

      // Marcas "+" decorativas (el Detalle también las poda: bajar el slider
      // limpia el ruido visual, no solo los enlaces)
      if (det > 0.2) {
        const nPlus = Math.floor(DECOR.plus.length * det);
        ctx.strokeStyle = hv >= 0 ? "rgba(240,236,230,.14)" : "rgba(240,236,230,.42)";
        ctx.lineWidth = DPR * 0.6;
        for (let k = 0; k < nPlus; k++) {
          const p = DECOR.plus[k];
          const q = P(p.x, p.y, p.z);
          const s = q[3] * DPR * 2.4;
          ctx.beginPath();
          ctx.moveTo(q[0] - s, q[1]);
          ctx.lineTo(q[0] + s, q[1]);
          ctx.moveTo(q[0], q[1] - s);
          ctx.lineTo(q[0], q[1] + s);
          ctx.stroke();
        }
      }

      // Painter's algorithm: nodos ordenados por profundidad, 1 sort por
      // frame (barato con ~160 items). Los dígitos 0-9 flotantes del
      // prototipo fueron ELIMINADOS (feedback: "los números no tienen mucho
      // sentido, sácalos") — la única textura decorativa son las marcas "+".
      type Item = {
        z: number;
        x: number;
        y: number;
        sc: number;
        c: string;
        r: number;
        s2: number;
        k: number;
      };
      const items: Item[] = [];
      for (let k = 0; k < scene.nodes.length; k++) {
        const q = NP[k];
        const stt = hv < 0 ? 1 : k === hv ? 2 : nb && nb.has(k) ? 1 : 0;
        items.push({
          z: q[2],
          x: q[0],
          y: q[1],
          sc: q[3],
          c: scene.color[k],
          r: scene.radius[k],
          s2: stt,
          k,
        });
      }
      items.sort((a, b) => b.z - a.z);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const o of items) {
        const dim = o.s2 === 0;
        const big = o.s2 === 2;
        const rr = Math.max(0.6, DPR * o.r * o.sc * (big ? 1.3 : 1));
        // halo barato con arco (sin shadowBlur)
        ctx.globalAlpha = dim ? 0.05 : big ? 0.32 : 0.16;
        ctx.fillStyle = o.c;
        ctx.beginPath();
        ctx.arc(o.x, o.y, rr * (big ? 2.9 : 2.2), 0, 7);
        ctx.fill();
        ctx.globalAlpha = dim ? 0.18 : big ? 1 : 0.9;
        ctx.beginPath();
        ctx.arc(o.x, o.y, rr, 0, 7);
        ctx.fill();
        // brillo especular
        ctx.globalAlpha = dim ? 0.1 : Math.min(1, 0.28 + o.sc * 0.5);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(o.x - rr * 0.3, o.y - rr * 0.3, rr * 0.3, 0, 7);
        ctx.fill();
        if (big) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = J.goldHi;
          ctx.lineWidth = 1.5 * DPR;
          ctx.beginPath();
          ctx.arc(o.x, o.y, rr * 1.75, 0, 7);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        // Tag "Nombres" — labels REALES de workspace del usuario
        if (namesRef.current && scene.nodes[o.k].kind === "workspace" && !dim) {
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = J.cream;
          ctx.font = `500 ${Math.max(8, Math.round(9 * DPR))}px "JetBrains Mono", monospace`;
          ctx.fillText(scene.nodes[o.k].name.slice(0, 22), o.x, o.y + rr + 9 * DPR);
          ctx.globalAlpha = 1;
        }
      }
    };

    // Un solo rAF por canvas, con pausa cuando la pestaña está oculta.
    // Anti-tiriteo parte 2: si NADA cambia (sin rotación efectiva, sin drag,
    // sin mouse encima y sin estado nuevo) el frame se SALTA por completo —
    // un canvas que no se redibuja no puede vibrar (y no quema CPU).
    let raf = 0;
    let running = true;
    const frame = () => {
      if (!running) return;
      const spinning = rotatingRef.current && speedRef.current > 0 && !reduced;
      if (spinning || st.dragging || st.mouseIn || st.dirty) {
        st.dirty = false;
        drawFrame();
      } else {
        // sin dibujo: mantener el reloj fresco para que la rotación no
        // "salte" al reanudarse tras un rato quieta
        st.lastT = 0;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const onVis = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else if (!running) {
        running = true;
        st.lastT = 0;
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener("visibilitychange", onVis);

    // m35: Pointer Events (mouse + touch + pen) en vez de mouse*.
    // setPointerCapture mantiene el drag aunque el puntero salga del canvas
    // (reemplaza el mouseup en window del v1). Drag multi-eje:
    // el drag — horizontal rota el yaw, vertical inclina el tilt
    // (clampeado para no voltear los planos). touch-action: ver el JSX.
    // Órbita vertical COMPLETA: tilt ∈ [−π/2, +π/2]. Por la proyección
    // (Z2 = y·sin(tilt) + Z0·cos(tilt)), tilt = +π/2 acerca el plano VERDE
    // (y=−0.92) → vista desde ABAJO; tilt = −π/2 acerca el plano DORADO
    // (y=+0.92) → vista desde ARRIBA (antes solo se llegaba a
    // la de abajo). Arrastrar hacia abajo pasa por el perfil (tilt 0, planos
    // de canto) y sigue por encima — orbit-control estándar. El clamp del
    // denominador en P() aguanta ambas perpendiculares sin flip.
    const TILT_MIN = -Math.PI / 2;
    const TILT_MAX = Math.PI / 2;
    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      st.mouseX = (e.clientX - r.left) * DPR;
      st.mouseY = (e.clientY - r.top) * DPR;
      st.mouseIn = true;
      if (st.dragging) {
        const dx = e.clientX - st.dragX;
        const dy = e.clientY - st.dragY;
        st.yaw += dx * 0.004;
        // Signo INVERTIDO a propósito (feedback: "arrastro para abajo y se
        // va para arriba"): arrastrar hacia ARRIBA sube la cámara (vista
        // cenital), hacia ABAJO la baja al horizonte — mapeo orbit-control
        // estándar (Google Earth / three.js).
        st.tilt = Math.min(TILT_MAX, Math.max(TILT_MIN, st.tilt - dy * 0.003));
        st.dragX = e.clientX;
        st.dragY = e.clientY;
        // movementX/Y no existen en todos los pointer events táctiles —
        // el delta de clientX/clientY es la señal fiable de arrastre.
        st.moved += Math.abs(dx) + Math.abs(dy);
      }
      const tip = tipRef.current;
      if (tip) {
        const wr = wrap.getBoundingClientRect();
        const lx = Math.min(e.clientX - wr.left + 14, Math.max(8, wr.width - 250));
        const ty = Math.min(e.clientY - wr.top + 14, Math.max(8, wr.height - 96));
        tip.style.left = `${lx}px`;
        tip.style.top = `${ty}px`;
      }
    };
    const onLeave = () => {
      st.mouseIn = false;
      st.dragging = false;
      st.dirty = true;
    };
    const onDown = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      st.mouseX = (e.clientX - r.left) * DPR;
      st.mouseY = (e.clientY - r.top) * DPR;
      st.mouseIn = true;
      st.dragging = true;
      st.dragX = e.clientX;
      st.dragY = e.clientY;
      st.moved = 0;
      canvas.setPointerCapture?.(e.pointerId);
    };
    // Tap/click (pointerup sin arrastre) sobre un nodo → onSelect
    // (Inspector). En touch no hay hover previo al pointerdown: hit-test
    // directo con la posición del tap.
    const onUp = (e: PointerEvent) => {
      if (st.dragging && st.moved < 5) {
        const k = st.hover >= 0 ? st.hover : hitTest(st.mouseX, st.mouseY);
        if (k >= 0) onSelectRef.current(scene.nodes[k]);
      }
      st.dragging = false;
      st.dirty = true;
      if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      // En touch el puntero desaparece al levantar el dedo — no dejar el
      // tooltip pegado como si hubiera hover.
      if (e.pointerType !== "mouse") st.mouseIn = false;
    };
    const onCancel = (e: PointerEvent) => {
      st.dragging = false;
      st.mouseIn = false;
      st.dirty = true;
      if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    };
    // Wheel-zoom SOLO con Ctrl/Meta (listener no-pasivo para poder
    // preventDefault del zoom del browser); sin modificador el evento sigue
    // su curso y la página scrollea normal — cero scroll-trap.
    const onWheel = (e: WheelEvent) => {
      if (embedded) return;
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const k = Math.exp(-e.deltaY * 0.0012);
      st.zoom = Math.min(2.5, Math.max(0.5, st.zoom * k));
      st.dirty = true;
    };

    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("pointerdown", onDown);
    // Con pointer capture, el pointerup llega al canvas aunque el puntero
    // se suelte fuera (equivale al mouseup en window del v1).
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onCancel);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onCancel);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [scene, embedded]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <div ref={wrapRef} className="relative min-h-[380px] w-full flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          className="absolute inset-0"
          // Decisión touch-action: touch-action
          // se evalúa al INICIO del gesto — toggléarlo en pointerdown no
          // afecta el gesto en curso (con pan-y el browser secuestra el drag
          // vertical, scrollea y dispara pointercancel antes de que podamos
          // reaccionar), así que "none solo durante pointer capture" no es
          // fiable. Por eso:
          //  - /memory (no-embedded): "none" — el canvas llena el stage y es
          //    la superficie interactiva principal; el drag vertical táctil
          //    controla el tilt. Si la columna stackea en móvil, el scroll
          //    sigue disponible desde fuera del canvas.
          //  - embedded (home): "pan-y" — el grafo convive con una página
          //    que SÍ scrollea; ahí el drag horizontal rota (yaw) y el
          //    vertical queda para el scroll (tilt táctil solo en /memory;
          //    con mouse funciona en ambos). Cero scroll-trap en el home.
          style={{ touchAction: embedded ? "pan-y" : "none" }}
          role="img"
          aria-label="Grafo de memoria 2.5D — Obsidian, Claude y Pinecone"
        />

        {/* Empty state real-frío: comando exacto para salir de él */}
        {showEmptyState && (
          <div className="pointer-events-none absolute inset-0 z-[6] grid place-items-center">
            <div
              className="max-w-xs rounded-lg border px-4 py-3 text-center font-mono text-[11px] text-muted-foreground backdrop-blur"
              style={{ borderColor: "var(--line)", background: "rgba(5,5,5,0.72)" }}
            >
              Aún no hay memoria indexada — corre{" "}
              <span className="text-gold-hi">bun run aggregate</span> después de usar Claude Code.
            </div>
          </div>
        )}

        {/* Leyenda por tipo/estado (colores client-side, no node.color).
            Oculta en móvil (patrón v1): a 375px pisa los nodos del grafo. */}
        <div className="pointer-events-none absolute bottom-2 left-1/2 z-[5] hidden max-w-full -translate-x-1/2 flex-wrap justify-center gap-x-3.5 gap-y-1 px-2 font-mono text-[10px] tracking-wider text-muted-foreground md:flex">
          <LegendDot c={J.green} label="Núcleo" />
          <LegendDot c={J.cream} label="Workspace" />
          <LegendDot c={J.gold} label="Archivo" />
          <LegendDot c={J.violet} label="Decisión / Vector" />
          <LegendDot c={J.orange} label="Obsoleto" />
          <LegendDot c={J.pink} label="Faltante" />
        </div>

        {/* Tooltip — contenido React (escape XSS implícito) */}
        <div
          ref={tipRef}
          className="pointer-events-none absolute z-[7] max-w-[240px] rounded-[7px] border px-2.5 py-2"
          style={{
            display: hoverNode ? "block" : "none",
            borderColor: "var(--gold)",
            background: "rgba(10,8,2,0.92)",
            boxShadow: "0 6px 24px rgba(0,0,0,.55)",
          }}
        >
          {hoverNode && <TipContent node={hoverNode} wsInfo={wsInfo} />}
        </div>
      </div>

      {/* Barra de controles — desaparece completa en embedded (home) */}
      {!embedded && (
        <div
          className="flex flex-col gap-3 border-t px-3 py-2.5 lg:flex-row lg:items-center lg:gap-5"
          style={{ borderColor: "var(--line)" }}
        >
          {/* Tags de capas (reemplazan al selector
              Macro/Medio/Micro/Total del prototipo) — cada uno prende/apaga SU capa */}
          <div className="flex items-center gap-1.5">
            <span className="mr-1 font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
              Capas
            </span>
            <TagToggle
              on={showNames}
              onClick={() => setShowNames((v) => !v)}
              label="Nombres"
              hint="Nombres reales de tus workspaces sobre el grafo"
            />
            <TagToggle
              on={showLinks}
              onClick={() => setShowLinks((v) => !v)}
              label="Conexiones"
              hint="Aristas del grafo (las del nodo bajo el cursor se muestran siempre)"
            />
          </div>

          <div
            className="hidden w-px self-stretch lg:block"
            style={{ background: "var(--line)" }}
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setRotating((r) => !r)}
              className="flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
              style={{ borderColor: "var(--line)" }}
              title={rotating ? "Pausar rotación" : "Reanudar rotación"}
            >
              {rotating ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {rotating ? "Pausa" : "Reanudar"}
            </button>

            {/* Velocidad del giro automático en su eje (0 = quieto) */}
            <div className="flex min-w-[120px] items-center gap-2" title="Velocidad de giro">
              <Zap className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
              <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                Giro
              </span>
              <input
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={speed}
                onChange={(e) => setSpeed(parseFloat(e.target.value))}
                aria-label="Velocidad de giro"
                className="h-px flex-1 accent-gold opacity-60 transition-opacity hover:opacity-100"
              />
              <span className="w-7 font-mono text-[9px] text-muted-foreground tabular-nums">
                {speed.toFixed(1)}×
              </span>
            </div>

            {/* Detalle: recorta enlaces por relevancia + textura decorativa */}
            <div
              className="flex min-w-[140px] items-center gap-2"
              title="Menos detalle = solo la estructura relevante (la espina hub→workspace y decisiones quedan siempre)"
            >
              <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                Detalle
              </span>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={detail}
                onChange={(e) => setDetail(parseFloat(e.target.value))}
                aria-label="Nivel de detalle del grafo"
                className="h-px flex-1 accent-gold opacity-60 transition-opacity hover:opacity-100"
              />
            </div>
          </div>

          <div className="flex items-center gap-4 lg:ml-auto">
            <div className="hidden gap-3 font-mono text-[10px] tabular-nums md:flex">
              <span>
                <span className="text-muted-foreground">Nodos</span>{" "}
                <span className="text-gold">{data.nodes.length}</span>
              </span>
              <span>
                <span className="text-muted-foreground">Aristas</span>{" "}
                <span className="text-gold">
                  {drawnLinks < data.links.length
                    ? `${drawnLinks} de ${data.links.length}`
                    : data.links.length}
                </span>
              </span>
              {recalled7d !== null && (
                <span>
                  <span className="text-muted-foreground">Recordados 7d</span>{" "}
                  <span className="text-ok">{recalled7d}</span>
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function LegendDot({ c, label }: { c: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span
        aria-hidden
        className="inline-block h-2 w-2 rounded-full"
        style={{ background: c, boxShadow: `0 0 6px ${c}` }}
      />
      {label}
    </span>
  );
}

/* Tag prendible/apagable (reemplaza al selector de vistas
   Macro/Medio/Micro/Total del prototipo — el punto izquierdo declara el estado on/off) */
function TagToggle({
  on,
  onClick,
  label,
  hint,
}: {
  on: boolean;
  onClick: () => void;
  label: string;
  hint: string;
}) {
  return (
    <button
      onClick={onClick}
      title={hint}
      role="switch"
      aria-checked={on}
      className={`flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider transition-colors ${
        on ? "text-gold" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {/* Switch de verdad (feedback: los chips no se cachaban como botones):
          pista + perilla que se desliza, dorada al encender. */}
      <span
        aria-hidden
        className="relative inline-block h-4 w-8 shrink-0 rounded-full border transition-colors"
        style={{
          borderColor: on ? "var(--gold)" : "var(--line)",
          background: on
            ? "color-mix(in oklab, var(--gold) 25%, transparent)"
            : "rgba(255,255,255,0.05)",
        }}
      >
        <span
          className="absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full transition-all duration-200"
          style={{
            left: on ? "calc(100% - 14px)" : "2px",
            background: on ? "var(--gold)" : "var(--muted-foreground)",
            boxShadow: on ? "0 0 8px var(--gold)" : "none",
          }}
        />
      </span>
      {label}
    </button>
  );
}

export default MemoryGraph2D;
