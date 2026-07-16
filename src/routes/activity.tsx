/*
 * /activity v2 "JARVIS" — feed de ejecuciones estilo cockpit.
 *
 * Contratos que esta vista honra (mapa-activity-workspaces.md + sección 25
 * de mapa-index-home.md, que se muda del home acá):
 *  - Cero números inventados: todo sale de ld.runs / ld.daily reales o hay
 *    empty-state honesto con la instrucción exacta para poblarlo.
 *  - "Sesiones por día": días sin actividad = 0, jamás backfilled.
 *  - Timestamps del aggregator llegan en EN ("3h ago") — se traducen SOLO
 *    en display con agoEs; el JSON no se toca.
 *  - Nada de globals `let` a nivel módulo mutados en render (patrón v1
 *    eliminado): la data viaja por props desde useLiveData().
 */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Terminal,
  GitBranch,
  Globe,
  FileEdit,
  Search,
  FileText,
  FileCode,
  FileBarChart,
  FileImage,
  File,
  TrendingUp,
} from "lucide-react";
import { StatusPill } from "@/components/status-pill";
import { ModelStrip, ModelLogo, MODELS, type ModelKey } from "@/components/model-logos";
import { useLiveData } from "@/lib/use-live-data";
import { ContentPage } from "@/components/jarvis/stage";
import { ExportButton } from "@/components/malix-features";

/* ── Helpers a nivel módulo (declarados ANTES de su uso: TanStack code-split) ── */

const MODEL_KEYS: ModelKey[] = ["claude", "openai", "gemini", "llama", "deepseek"];

// Fallback decorativo SOLO cuando el run no trae `model` (hash estable por id).
function modelForRun(id: string): ModelKey {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const bias = [0, 0, 0, 0, 1, 1, 2, 3, 4];
  return MODEL_KEYS[bias[h % bias.length]];
}

// Mapea el nombre real del modelo (emitido por el aggregator) a un ModelKey
// para el logo/strip. Preferimos esto sobre el hash de modelForRun() — el
// modelo real es dato honesto, el hash era decorativo.
function modelKeyFromName(m: string): ModelKey {
  const s = (m || "").toLowerCase();
  if (s.includes("claude")) return "claude";
  if (s.includes("gpt") || s.includes("openai") || s.includes("codex") || /\bo[134]\b/.test(s))
    return "openai";
  if (s.includes("gemini")) return "gemini";
  if (s.includes("llama")) return "llama";
  if (s.includes("deepseek")) return "deepseek";
  return "claude";
}

// Id real del aggregator → nombre EXACTO legible del modelo (el operador
// quiere saber QUÉ modelo corrió, no solo el proveedor).
//   "claude-opus-4-8"            → "Opus 4.8"
//   "claude-fable-5"             → "Fable 5"
//   "claude-haiku-4-5-20251001"  → "Haiku 4.5"  (sufijo-fecha del snapshot fuera)
//   "gpt-5.4" / "openai-codex/gpt-5.4" → "GPT-5.4"
// SOLO se llama con un `model` real del aggregator — si el run no lo trae,
// el caller muestra el nombre del proveedor (jamás se inventa un modelo).
function prettyModelName(m: string): string {
  const raw = (m || "").trim();
  if (!raw) return "";
  // Quitar prefijos de proveedor: "openai-codex/", "anthropic/", "claude-", etc.
  const s = raw
    .toLowerCase()
    .replace(/^[a-z0-9._-]*\//, "")
    .replace(/^(?:claude|anthropic)-/, "");
  // Familia GPT: sigla en mayúsculas, guiones numéricos → puntos ("gpt-5-4" → "GPT-5.4").
  const gpt = /^gpt[-.]?(.*)$/.exec(s);
  if (gpt) {
    const ver = gpt[1].replace(/-(?=\d)/g, ".");
    return ver ? `GPT-${ver}` : "GPT";
  }
  // Genérico: familia capitalizada + versión con puntos (4-8 → 4.8); los
  // sufijos-fecha de 8 dígitos (snapshot, no modelo distinto) se omiten.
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

// "3h ago" → "hace 3h"; "just now" → "ahora mismo". El aggregator emite el
// formato inglés "ago" (igual que recentProjects); acá lo mostramos en español.
// SOLO se prefija "hace " a relativos pasados válidos ("3h", "19d", ya
// traducido "hace 3h") — cualquier otro valor (ISO, "in 3h", basura) degrada
// a "—" en vez de fabricar un "hace <lo que sea>" absurdo.
function agoEs(s: string | undefined | null): string {
  if (!s) return "—";
  const t = s.trim();
  if (/^(just now|ahora mismo)$/i.test(t)) return "ahora mismo";
  const rel = t.replace(/^hace\s+/i, "").replace(/\s+ago$/i, "");
  if (/^\d+\s*[smhd]\b/i.test(rel)) return `hace ${rel}`;
  return "—";
}

// "19d ago" / "3h ago" / "just now" → minutos (para ordenar por Inicio).
// null = no parseable: esas filas van al final, nunca se inventa un valor.
function agoToMinutes(s: unknown): number | null {
  if (typeof s !== "string" || !s) return null;
  if (/just now|ahora/i.test(s)) return 0;
  const m = /^(\d+)\s*([mhd])\b/i.exec(s.trim());
  if (!m) return null;
  const n = parseInt(m[1], 10);
  const unit = m[2].toLowerCase();
  return unit === "m" ? n : unit === "h" ? n * 60 : n * 1440;
}

// "18d 3h" / "5m 12s" / "45s" → segundos (para ordenar por Duración).
// Suma cada par número+unidad; null si no aparece ninguno.
function durationToSeconds(s: unknown): number | null {
  if (typeof s !== "string" || !s) return null;
  let total = 0;
  let found = false;
  for (const m of s.matchAll(/(\d+)\s*([dhms])/gi)) {
    found = true;
    const n = parseInt(m[1], 10);
    const unit = m[2].toLowerCase();
    total += unit === "d" ? n * 86400 : unit === "h" ? n * 3600 : unit === "m" ? n * 60 : n;
  }
  return found ? total : null;
}

const toolIcons: Record<string, any> = {
  shell: Terminal,
  git: GitBranch,
  browser: Globe,
  "file edit": FileEdit,
  search: Search,
};

const typeIcons: Record<string, any> = {
  research: FileText,
  review: FileText,
  page: FileCode,
  report: FileBarChart,
  summary: FileText,
  outline: FileText,
  audit: FileBarChart,
  data: FileImage,
};

const panelStyle = {
  background: "var(--hud-panel)",
  borderColor: "var(--line)",
} as const;

export const Route = createFileRoute("/activity")({
  head: () => ({
    meta: [
      { title: "Actividad — Motor Agéntico" },
      { name: "description", content: "Sesiones de Claude Code y los resultados que produjeron." },
    ],
  }),
  component: ActivityPage,
});

function ActivityPage() {
  const ld = useLiveData();
  // __loading suprime el badge durante el fetch inicial (contrato use-live-data).
  const showDemoBadge = ld?.isExample === true && ld?.__loading !== true;
  const runs: any[] = Array.isArray(ld?.runs) ? ld.runs : [];
  // Un run null/corrupto del aggregator no debe tumbar la vista completa:
  // se filtra UNA vez acá y todos los consumers (header, tabs, tabla,
  // timeline, usage) trabajan sobre la lista saneada.
  const safeRuns = useMemo(() => runs.filter((r) => r && typeof r === "object"), [runs]);
  const resultados: any[] = Array.isArray(ld?.resultados) ? ld.resultados : [];
  const [tab, setTab] = useState<"runs" | "resultados">("runs");

  return (
    <ContentPage wide>
      <div className="mx-auto max-w-[1400px]">
        <header className="mb-8">
          <div className="section-band">
            <div className="eyebrow">// actividad</div>
            {showDemoBadge && (
              <span
                title="Datos de demo incluidos en el repo. Corre `bun run scripts/aggregate.ts` para poblar con tu actividad real de ~/.claude/."
                className="shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-[0.18em]"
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
          <h1 className="font-display text-3xl font-bold tracking-tight md:text-4xl">
            <span className="text-gold tabular-nums">{safeRuns.length}</span>{" "}
            <span className="text-lg font-semibold text-muted-foreground md:text-xl">
              ejecuciones ·{" "}
            </span>
            <span className="text-gold tabular-nums">{resultados.length}</span>{" "}
            <span className="text-lg font-semibold text-muted-foreground md:text-xl">
              resultados
            </span>
          </h1>
          <p className="mt-2 font-mono text-[11px] tracking-wider text-muted-foreground">
            Cada sesión de Claude Code y el artefacto que produjo.
          </p>
          <div className="mt-4">
            <ExportButton liveData={ld} />
          </div>
        </header>

        {/* Sección 25 (mudada del home): actividad de 14 días, siempre arriba */}
        <DailyActivitySection daily={ld?.daily} />

        <div className="section-band mt-10">
          <div className="eyebrow">// feed de ejecuciones</div>
        </div>

        <div className="mb-6 flex gap-1 border-b" style={{ borderColor: "var(--line)" }}>
          {(["runs", "resultados"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`-mb-px border-b-2 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.18em] transition-colors ${
                tab === t
                  ? "border-[var(--gold)] text-gold"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {t === "runs" ? "ejecuciones" : "resultados"}
              <span className="ml-1.5 text-[10px] tabular-nums opacity-70">
                {t === "runs" ? safeRuns.length : resultados.length}
              </span>
            </button>
          ))}
        </div>

        {safeRuns.length === 0 && resultados.length === 0 ? (
          <div
            className="rounded-[10px] border border-dashed p-10 text-center font-mono text-[12px] text-muted-foreground"
            style={{ borderColor: "var(--line)" }}
          >
            Todavía no hay ejecuciones registradas — corre{" "}
            <code className="text-gold-hi">bun run aggregate</code> para escanear tu actividad de{" "}
            <code className="text-gold-hi">~/.claude/</code> y poblar este feed.
          </div>
        ) : tab === "runs" ? (
          <RunsView runs={safeRuns} />
        ) : (
          <OutputsView resultados={resultados} />
        )}
      </div>
    </ContentPage>
  );
}

/* ── Sesiones por día (14d) ─────────────────────────────────────────────── */

type DayRow = { date: string; isToday: boolean; label: string; sessions: number };

function DailyActivitySection({ daily }: { daily: unknown }) {
  // "Hoy" se fija post-mount: el primer render cliente debe ser idéntico al
  // del server (regla SSR v2: nada de hora local en el render inicial).
  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => {
    setToday(new Date());
  }, []);

  // 14 días de calendario, hoy primero. Días con actividad real (ld.daily)
  // muestran su conteo real (~6 mensajes por sesión); días sin actividad
  // quedan en 0, jamás backfilled con data sintética — ralo el día uno,
  // se llena solo con el uso.
  const rows: DayRow[] | null = useMemo(() => {
    if (!today) return null;
    const realByDay = new Map<string, number>();
    if (Array.isArray(daily)) {
      for (const d of daily as any[]) {
        if (d?.day) realByDay.set(String(d.day), Number(d.messages) || 0);
      }
    }
    const out: DayRow[] = [];
    for (let i = 0; i <= 13; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      // Key por fecha LOCAL (mismo patrón que useStreak en src/lib/streak.ts):
      // toISOString() daba la fecha UTC y pasadas las ~20:00 en Chile "Hoy"
      // apuntaba al día UTC siguiente, que no existe en los buckets → 0 ses.
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const messages = realByDay.get(iso) ?? 0;
      const sessions = messages > 0 ? Math.max(1, Math.round(messages / 6)) : 0;
      out.push({
        date: iso,
        isToday: i === 0,
        label:
          i === 0
            ? "Hoy"
            : i === 1
              ? "Ayer"
              : d.toLocaleDateString("es", { weekday: "short", month: "short", day: "numeric" }),
        sessions,
      });
    }
    return out;
  }, [daily, today]);

  const totalSessions = rows ? rows.reduce((a, d) => a + d.sessions, 0) : 0;
  // Tendencia: semana actual (hoy..6d atrás) vs. la anterior (7d..13d).
  // Solo se muestra con base real (prev7 > 0) y delta ≠ 0 — sin base, la
  // píldora se omite. (En v1 las semanas estaban comparadas al revés; acá
  // el signo refleja la realidad: más sesiones esta semana → tendencia +.)
  const last7 = rows ? rows.slice(0, 7).reduce((a, d) => a + d.sessions, 0) : 0;
  const prev7 = rows ? rows.slice(7).reduce((a, d) => a + d.sessions, 0) : 0;
  const trendPct = prev7 > 0 ? Math.round(((last7 - prev7) / prev7) * 100) : 0;
  // max ≥ 1 evita 0/0 → NaN% cuando los 14 días están en 0 (arranque frío).
  const max = rows ? Math.max(1, ...rows.map((d) => d.sessions)) : 1;

  return (
    <section aria-label="Sesiones por día">
      <div className="section-band">
        <div className="eyebrow">// sesiones por día</div>
      </div>
      <div className="overflow-hidden rounded-[10px] border backdrop-blur-[3px]" style={panelStyle}>
        <div
          className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b px-4 py-3"
          style={{ borderColor: "var(--line)" }}
        >
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Total 14d
          </span>
          <span className="font-display text-base font-bold tabular-nums text-gold">
            {totalSessions}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            sesiones
          </span>
          {rows && trendPct !== 0 && (
            <span
              className={`ml-auto inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums ${
                trendPct > 0 ? "text-ok" : "text-destructive"
              }`}
            >
              <TrendingUp className={`h-3.5 w-3.5 ${trendPct < 0 ? "rotate-180" : ""}`} />
              {trendPct > 0 ? "+" : ""}
              {trendPct}% semana vs. anterior
            </span>
          )}
        </div>

        {rows && (
          <div className="divide-y divide-line">
            {rows.map((d) => {
              const pct = (d.sessions / max) * 100;
              return (
                <div
                  key={d.date}
                  className="grid grid-cols-[88px_1fr_60px] items-center gap-3 px-4 py-2 md:grid-cols-[130px_1fr_72px]"
                >
                  <div
                    className={`truncate font-mono text-[11px] ${
                      d.isToday ? "font-semibold text-gold-hi" : "text-muted-foreground"
                    }`}
                  >
                    {d.label}
                  </div>
                  <div className="relative h-4 overflow-hidden rounded-full bg-white/[0.05]">
                    <div
                      className="absolute inset-y-0 left-0 rounded-full transition-all"
                      style={{
                        width: `${pct}%`,
                        background: d.isToday
                          ? "linear-gradient(90deg, var(--gold), var(--gold-hi))"
                          : "linear-gradient(90deg, rgba(245,179,1,0.7), rgba(245,179,1,0.35))",
                        boxShadow: d.isToday ? "0 0 16px rgba(255,212,0,0.5)" : undefined,
                      }}
                    />
                  </div>
                  <div className="text-right font-mono text-[11px] tabular-nums">
                    <span
                      className={
                        d.isToday ? "font-semibold text-foreground" : "text-muted-foreground"
                      }
                    >
                      {d.sessions}
                    </span>
                    <span className="text-muted-foreground/50"> ses.</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {rows && totalSessions === 0 && (
          <div
            className="border-t px-4 py-3 font-mono text-[11px] text-muted-foreground"
            style={{ borderColor: "var(--line)" }}
          >
            Sin sesiones en los últimos 14 días — corre{" "}
            <code className="text-gold-hi">bun run aggregate</code> para escanear tu actividad real
            de <code className="text-gold-hi">~/.claude/</code>.
          </div>
        )}
      </div>
    </section>
  );
}

/* ── Tab ejecuciones ────────────────────────────────────────────────────── */

/* Ordenamiento de la tabla de ejecuciones.
   Claves numéricas (started/duration/tokens/cost) arrancan descendente
   (lo más grande/reciente primero); las de texto, ascendente. `null` =
   orden original del aggregator (recencia). Valores no parseables van
   SIEMPRE al final, en ambas direcciones — no se les inventa un orden. */
type SortKey =
  | "id"
  | "model"
  | "workspace"
  | "skill"
  | "started"
  | "duration"
  | "status"
  | "tokens"
  | "cost";

const NUMERIC_KEYS: ReadonlySet<SortKey> = new Set(["started", "duration", "tokens", "cost"]);

function sortValue(r: any, key: SortKey): string | number | null {
  switch (key) {
    case "id":
      return typeof r?.id === "string" ? r.id : null;
    case "model": {
      // Con `model` real se ordena por el nombre exacto ("Opus 4.8", "Fable 5");
      // sin él, por el nombre del proveedor del fallback (mismo criterio que
      // muestra la celda — el sort refleja lo que el ojo ve).
      if (typeof r?.model === "string" && r.model) return prettyModelName(r.model);
      return MODELS[modelForRun(String(r?.id ?? ""))].name;
    }
    case "workspace":
      return typeof r?.workspace === "string" && r.workspace !== "—" ? r.workspace : null;
    case "skill":
      return typeof r?.skill === "string" && r.skill !== "—" ? r.skill : null;
    case "started": // Menos minutos atrás = más reciente. Se niega para que "descendente"
    // signifique "lo más reciente primero" (consistente con tokens/costo).
    {
      const m = agoToMinutes(r?.started);
      return m === null ? null : -m;
    }
    case "duration":
      return durationToSeconds(r?.duration);
    case "status":
      return typeof r?.status === "string" ? r.status : null;
    case "tokens":
      return Number.isFinite(r?.tokens) ? r.tokens : null;
    case "cost":
      return Number.isFinite(r?.cost) ? r.cost : null;
  }
}

/* Header de columna ordenable: click alterna asc/desc, con indicador ▲/▼
   y aria-sort para lectores de pantalla. Las columnas no ordenadas muestran
   el glifo neutro ⇅ al hover. */
function SortableTh({
  label,
  k,
  sortKey,
  sortDir,
  onSort,
  right,
}: {
  label: string;
  k: SortKey;
  sortKey: SortKey | null;
  sortDir: "asc" | "desc";
  onSort: (k: SortKey) => void;
  right?: boolean;
}) {
  const active = sortKey === k;
  return (
    <th
      aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : undefined}
      className={`px-4 py-3 font-medium ${right ? "text-right" : "text-left"}`}
    >
      <button
        type="button"
        onClick={() => onSort(k)}
        title={`Ordenar por ${label.toLowerCase()}`}
        className={`group inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] uppercase tracking-[0.18em] transition-colors ${
          active ? "text-gold" : "text-muted-foreground hover:text-foreground"
        } ${right ? "flex-row-reverse" : ""}`}
      >
        {label}
        <span aria-hidden className="w-2.5 text-[9px]">
          {active ? (
            sortDir === "asc" ? (
              "▲"
            ) : (
              "▼"
            )
          ) : (
            <span className="opacity-0 transition-opacity group-hover:opacity-50">⇅</span>
          )}
        </span>
      </button>
    </th>
  );
}

function RunsView({ runs }: { runs: any[] }) {
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const onSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(NUMERIC_KEYS.has(key) ? "desc" : "asc");
    }
  };

  const sortedRuns = useMemo(() => {
    if (!sortKey) return runs;
    const dir = sortDir === "asc" ? 1 : -1;
    // sort estable de Array.prototype.sort (V8/JSC): filas empatadas
    // conservan el orden de recencia del aggregator.
    return [...runs].sort((a, b) => {
      const va = sortValue(a, sortKey);
      const vb = sortValue(b, sortKey);
      if (va === null && vb === null) return 0;
      if (va === null) return 1; // sin valor → al final, en ambas direcciones
      if (vb === null) return -1;
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      return String(va).localeCompare(String(vb), "es", { sensitivity: "base" }) * dir;
    });
  }, [runs, sortKey, sortDir]);

  // Línea de tiempo: SIEMPRE cronológica (más reciente primero), independiente
  // del sort de la tabla. Filas sin `started` parseable van al final — no se
  // les inventa una posición. Sort estable: empates conservan el orden del
  // aggregator.
  const timelineRuns = useMemo(() => {
    return [...runs].sort((a, b) => {
      const ma = agoToMinutes(a?.started);
      const mb = agoToMinutes(b?.started);
      if (ma === null && mb === null) return 0;
      if (ma === null) return 1;
      if (mb === null) return -1;
      return ma - mb;
    });
  }, [runs]);

  // Distribución por proveedor agregada de los runs reales.
  const usage = useMemo(() => {
    const totals = MODEL_KEYS.reduce<Record<ModelKey, { runs: number; tokens: number }>>(
      (acc, k) => ({ ...acc, [k]: { runs: 0, tokens: 0 } }),
      {} as Record<ModelKey, { runs: number; tokens: number }>,
    );
    runs.forEach((r) => {
      const k = r?.model ? modelKeyFromName(r.model) : modelForRun(String(r?.id ?? ""));
      totals[k].runs += 1;
      totals[k].tokens += Number(r?.tokens) || 0;
    });
    const totalRuns = runs.length || 1;
    return MODEL_KEYS.reduce(
      (acc, k) => ({
        ...acc,
        [k]: {
          runs: totals[k].runs,
          share: Math.round((totals[k].runs / totalRuns) * 100),
          tokens: totals[k].tokens,
        },
      }),
      {} as Record<ModelKey, { runs: number; share: number; tokens: number }>,
    );
  }, [runs]);

  return (
    <>
      <section className="mb-8" aria-label="Modelos">
        <div className="mb-3">
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Modelos
          </div>
          <div className="font-display text-[13px] font-bold uppercase tracking-[0.12em] text-gold">
            Distribución de ejecuciones por proveedor
          </div>
        </div>
        <ModelStrip usage={usage} />
      </section>

      {/* Tabla con scroll horizontal propio en pantallas chicas: ninguna
          columna se pierde en móvil, solo se desplaza. */}
      <div
        className="mb-8 overflow-hidden rounded-[10px] border backdrop-blur-[3px]"
        style={panelStyle}
      >
        <div className="j-scroll overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr
                className="border-b font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground"
                style={{ borderColor: "var(--line)" }}
              >
                <SortableTh
                  label="Ejecución"
                  k="id"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                />
                <SortableTh
                  label="Modelo"
                  k="model"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                />
                <SortableTh
                  label="Workspace"
                  k="workspace"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                />
                <SortableTh
                  label="Skill"
                  k="skill"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                />
                <SortableTh
                  label="Inicio"
                  k="started"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                />
                <SortableTh
                  label="Duración"
                  k="duration"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                />
                <SortableTh
                  label="Estado"
                  k="status"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                />
                <th className="px-4 py-3 text-left font-medium">Herramientas</th>
                <SortableTh
                  label="Tokens"
                  k="tokens"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                  right
                />
                <SortableTh
                  label="Costo"
                  k="cost"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                  right
                />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sortedRuns.map((r) => {
                const hasRealModel = typeof r?.model === "string" && r.model !== "";
                const mk = hasRealModel
                  ? modelKeyFromName(r.model)
                  : modelForRun(String(r?.id ?? ""));
                // Nombre EXACTO del modelo cuando el aggregator lo emite
                // ("Opus 4.8", "Fable 5"); si el run no trae model, SOLO el
                // proveedor del fallback decorativo — jamás se inventa un
                // modelo exacto que no está en la data.
                const modelLabel = hasRealModel ? prettyModelName(r.model) : MODELS[mk].name;
                return (
                  <tr key={String(r?.id ?? "")} className="transition-colors hover:bg-white/[0.03]">
                    <td className="px-4 py-3 font-mono text-xs text-gold-hi">
                      {/* max-w + truncate: un id/workspace/skill hostil de 200
                          chars sin espacios no debe expandir la tabla y
                          esconder las columnas de la derecha. */}
                      <div
                        className="max-w-[180px] truncate"
                        title={typeof r?.id === "string" ? r.id : undefined}
                      >
                        {r.id}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-md border px-1.5 py-1"
                        style={{ borderColor: "var(--line)" }}
                        title={hasRealModel ? r.model : undefined}
                      >
                        <ModelLogo model={mk} size={12} />
                        <span className="whitespace-nowrap text-[11px]">{modelLabel}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      <div
                        className="max-w-[220px] truncate"
                        title={typeof r?.workspace === "string" ? r.workspace : undefined}
                      >
                        {r.workspace}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      <div
                        className="max-w-[220px] truncate"
                        title={typeof r?.skill === "string" ? r.skill : undefined}
                      >
                        {r.skill}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {agoEs(r.started)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">{r.duration}</td>
                    <td className="px-4 py-3">
                      <StatusPill status={r.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1">
                        {(Array.isArray(r.tools) ? r.tools : []).map((t: string) => {
                          const I = toolIcons[t] ?? Terminal;
                          return (
                            <span
                              key={t}
                              title={t}
                              className="rounded border p-1"
                              style={{ borderColor: "var(--line)" }}
                            >
                              <I className="h-3 w-3 text-muted-foreground" />
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      {Number.isFinite(r?.tokens) ? r.tokens.toLocaleString("es") : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-gold">
                      {Number.isFinite(r?.cost) ? `$${r.cost.toFixed(2)}` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="section-band">
        <div className="eyebrow">// línea de tiempo</div>
      </div>
      <div className="space-y-1.5">
        {timelineRuns.map((r) => (
          <div
            key={String(r?.id ?? "")}
            className="rounded-[8px] border px-3.5 py-2.5 backdrop-blur-[3px] transition-colors hover:border-gold"
            style={panelStyle}
          >
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span
                aria-hidden
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ background: "var(--gold)", boxShadow: "0 0 6px var(--gold)" }}
              />
              <span className="max-w-full truncate text-gold-hi">{r.id}</span>
              <StatusPill status={r.status} />
              <span
                className="max-w-full truncate text-muted-foreground"
                title={`${r?.workspace ?? ""} · ${r?.skill ?? ""}`}
              >
                {r.workspace} · {r.skill}
              </span>
              <span className="ml-auto tabular-nums text-muted-foreground">
                {agoEs(r.started)} · {r.duration}
              </span>
            </div>
            {/* summary real del aggregator — este es el único lugar donde se ve */}
            {r.summary ? (
              <p className="mt-1 overflow-hidden break-words pl-3.5 text-xs leading-relaxed text-muted-foreground">
                {r.summary}
              </p>
            ) : null}
          </div>
        ))}
      </div>
    </>
  );
}

/* ── Tab resultados ─────────────────────────────────────────────────────── */

// El aggregator emite runs por sesión (scripts/aggregate.ts → runs[]) pero
// todavía NO deriva resultados por ejecución: en modo real este tab siempre
// muestra el empty-state honesto (jamás filas fake tipo "PR #412 revisado").
function OutputsView({ resultados }: { resultados: any[] }) {
  if (resultados.length === 0) {
    return (
      <div
        className="rounded-[10px] border border-dashed p-10 text-center font-mono text-[12px] text-muted-foreground"
        style={{ borderColor: "var(--line)" }}
      >
        Los resultados por ejecución llegan en una próxima versión del aggregator — aparecerán aquí
        cuando <code className="text-gold-hi">scripts/aggregate.ts</code> los emita.
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
      {resultados.map((o) => {
        const I = typeIcons[o.type] ?? File;
        return (
          <div
            key={o.name}
            className="j-card-corner rounded-[10px] border p-4 backdrop-blur-[3px] transition-colors hover:border-gold"
            style={panelStyle}
          >
            <div className="mb-3 flex items-start gap-3">
              <div className="rounded-md border p-2" style={{ borderColor: "var(--line)" }}>
                <I className="h-4 w-4 text-gold" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{o.name}</div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {o.type} · {o.size}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <Meta label="Workspace" value={o.workspace} />
              <Meta label="Skill" value={o.skill} />
              <Meta label="Ejecución" value={o.run} mono />
              {/* updated llega en EN ("20m ago") — se traduce solo en display */}
              <Meta label="Actualizado" value={agoEs(o.updated)} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Meta({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-md border px-2 py-1.5" style={{ borderColor: "var(--line)" }}>
      <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </div>
      <div className={`truncate ${mono ? "font-mono" : ""}`}>{value}</div>
    </div>
  );
}
