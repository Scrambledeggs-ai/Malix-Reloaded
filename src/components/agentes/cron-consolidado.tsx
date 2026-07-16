/*
 * CronConsolidado — todo lo agendado cross-stack (launchd, OpenClaw,
 * Hermes, Codex). El panel "qué va a correr mientras duermes esta noche".
 *
 * Contrato (mapa-index-home §18):
 *  - return null mientras data===null (sin esqueleto falso).
 *  - Filtro SYS_PREFIXES: los plists de sistema (Google/Synology/Glaido)
 *    distraen del framing "la agenda de TU stack de IA".
 *  - Timeline 12h: línea "ahora" dorada, ejes +3/+6/+9/+12h, carriles
 *    greedy anti-solape, anclaje derecho si pct>55 para que no se corten.
 *  - Estado "atrasada" si nextRun < ahora; empty state con los 3 comandos.
 */
import { useEffect, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { EmptyCard, SectionHead } from "./util";

interface CronJob {
  id: string;
  name: string;
  source: "launchd" | "schtasks" | "openclaw" | "hermes" | "codex";
  cadence: string;
  enabled: boolean;
  nextRunAtMs: number | null;
  lastRunAtMs: number | null;
  lastRunStatus?: string | null;
  summary?: string | null;
}

// Constantes a nivel módulo ANTES de los componentes (TanStack code-split).
// launchd/schtasks comparten violeta; el resto usa el color de su agente.
const SOURCE_COLORS: Record<string, string> = {
  launchd: "#a78bfa",
  schtasks: "#a78bfa",
  openclaw: "#EF4444",
  hermes: "#FFD21E",
  codex: "#10D49C",
};
const SOURCE_LABELS: Record<string, string> = {
  launchd: "LaunchAgent",
  schtasks: "Windows",
  openclaw: "OpenClaw",
  hermes: "Hermes",
  codex: "Codex",
};

// Plists de sistema que no son agentes del usuario (Google Updater,
// Synology, Beestation…) — fuera del framing "tu stack de IA".
const SYS_PREFIXES = ["com.google.", "com.synology.", "Glaido"];

export function CronConsolidado() {
  const [data, setData] = useState<{ count: number; jobs: CronJob[] } | null>(null);
  const [showList, setShowList] = useState(false);

  useEffect(() => {
    let alive = true;
    async function poll() {
      try {
        const res = await fetch("/__crons_aggregate");
        if (!res.ok) return;
        const j = await res.json();
        if (alive) setData(j);
      } catch {
        /* ignorar — queda en null */
      }
    }
    void poll();
    const id = setInterval(poll, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  if (!data) {
    return null;
  }

  const userJobs = data.jobs.filter((j) => !SYS_PREFIXES.some((p) => j.name.startsWith(p)));

  // Orden: próxima corrida primero; sin nextRun al final, por nombre.
  const sorted = [...userJobs].sort((a, b) => {
    if (a.nextRunAtMs && b.nextRunAtMs) return a.nextRunAtMs - b.nextRunAtMs;
    if (a.nextRunAtMs && !b.nextRunAtMs) return -1;
    if (!a.nextRunAtMs && b.nextRunAtMs) return 1;
    return a.name.localeCompare(b.name);
  });

  // ¿Cuántas disparan en las próximas 12 horas?
  const WINDOW_MS = 12 * 60 * 60 * 1000;
  const next12h = sorted.filter(
    (j) => j.nextRunAtMs && j.nextRunAtMs > Date.now() && j.nextRunAtMs < Date.now() + WINDOW_MS,
  ).length;
  const hasTimeline = next12h > 0;

  return (
    <section>
      <SectionHead
        eyebrow="cron consolidado"
        title="Lo que va a correr automáticamente"
        description={
          next12h > 0 ? (
            <>
              <span className="font-semibold text-foreground">
                {next12h} tarea{next12h === 1 ? "" : "s"}
              </span>{" "}
              va{next12h === 1 ? "" : "n"} a correr en las próximas 12 horas — agendadas entre tu
              sistema, OpenClaw, Hermes y Codex. Mientras duermes, tu imperio trabaja.
            </>
          ) : (
            <>
              {sorted.length} tarea{sorted.length === 1 ? "" : "s"} agendada
              {sorted.length === 1 ? "" : "s"} entre tu sistema, OpenClaw, Hermes y Codex.
            </>
          )
        }
      />
      {sorted.length === 0 ? (
        <EmptyCard>
          No detectamos crons todavía. Agrega uno con{" "}
          <code className="text-foreground/80">openclaw cron add</code>,{" "}
          <code className="text-foreground/80">hermes cron</code>, o el programador de tu sistema
          (LaunchAgents en macOS, Programador de tareas en Windows).{" "}
          <code className="text-foreground/80">bun run install-dream</code> instala el del Sueño por
          ti.
        </EmptyCard>
      ) : (
        <>
          {hasTimeline && <CronTimeline jobs={sorted} windowMs={WINDOW_MS} />}
          {(showList || !hasTimeline) && (
            <div
              className={`overflow-hidden rounded-[10px] border backdrop-blur-[3px] ${hasTimeline ? "mt-3" : ""}`}
              style={{
                background: "var(--hud-panel)",
                borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
              }}
            >
              {sorted.map((j) => (
                <CronJobRow key={j.id} job={j} />
              ))}
            </div>
          )}
          {hasTimeline && (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={() => setShowList((v) => !v)}
                className="rounded-[6px] border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:border-gold hover:text-foreground"
                style={{ borderColor: "var(--line)" }}
              >
                {showList ? "Ocultar lista completa" : `Ver las ${sorted.length} tareas en lista`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/*
 * CronTimeline — línea de tiempo horizontal de las tareas de las próximas
 * N horas. Eje temporal (ahora → +12h), línea "ahora" dorada, bloques
 * posicionados por hora y coloreados por fuente. Empaque greedy de carriles
 * para que los bloques nunca se solapen.
 */
function CronTimeline({ jobs, windowMs }: { jobs: CronJob[]; windowMs: number }) {
  const now = Date.now();
  const inWindow = [...jobs]
    .filter(
      (j) => j.enabled && j.nextRunAtMs && j.nextRunAtMs >= now && j.nextRunAtMs <= now + windowMs,
    )
    .sort((a, b) => a.nextRunAtMs! - b.nextRunAtMs!);
  if (inWindow.length === 0) return null;

  // Greedy lane packing: cada bloque va al primer carril libre a su
  // izquierda. El color codifica la fuente; el carril es solo anti-solape.
  const lanes: CronJob[][] = [];
  const laneEnds: number[] = [];
  for (const j of inWindow) {
    const left = ((j.nextRunAtMs! - now) / windowMs) * 100;
    const estW = Math.min(34, Math.max(15, j.name.length * 0.85 + 10));
    let placed = false;
    for (let li = 0; li < lanes.length; li++) {
      if (left >= laneEnds[li] + 1.5) {
        lanes[li].push(j);
        laneEnds[li] = left + estW;
        placed = true;
        break;
      }
    }
    if (!placed) {
      lanes.push([j]);
      laneEnds.push(left + estW);
    }
  }

  const LANE_H = 32;
  const height = lanes.length * LANE_H + 4;
  const hours = Math.round(windowMs / 3_600_000);
  const sourcesPresent = [...new Set(inWindow.map((j) => j.source))];
  const humanFor = (ms: number) => {
    const m = Math.floor(ms / 60000);
    if (m < 60) return `+${m}m`;
    return `+${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`;
  };

  return (
    <div
      className="j-card-corner relative rounded-[10px] border p-5 backdrop-blur-[3px]"
      style={{
        background: "var(--hud-panel)",
        borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
      }}
    >
      <div className="mb-3 flex justify-between font-mono text-[10px] text-muted-foreground/70">
        <span style={{ color: "var(--gold)" }}>ahora</span>
        <span>+{Math.round(hours / 4)}h</span>
        <span>+{Math.round(hours / 2)}h</span>
        <span>+{Math.round((hours * 3) / 4)}h</span>
        <span>+{hours}h</span>
      </div>
      <div className="relative" style={{ height }}>
        {[0, 25, 50, 75, 100].map((p) => (
          <div
            key={p}
            className="absolute top-0 bottom-0 w-px"
            style={{ left: `${p}%`, background: "var(--line)" }}
          />
        ))}
        <div
          className="absolute top-0 bottom-0 z-10 w-0.5"
          style={{ left: 0, background: "var(--gold)", boxShadow: "0 0 8px var(--gold)" }}
        />
        {lanes.map((lane, li) =>
          lane.map((j) => {
            const color = SOURCE_COLORS[j.source] ?? "#9aa3b0";
            const pct = Math.max(0.4, Math.min(100, ((j.nextRunAtMs! - now) / windowMs) * 100));
            const human = humanFor(j.nextRunAtMs! - now);
            // Las tareas de la mitad derecha se anclan por su borde DERECHO
            // (crecen hacia la izquierda) para que las cercanas a +12h no se
            // salgan del contenedor y se corten.
            const anchorRight = pct > 55;
            const pos = anchorRight
              ? { right: `${100 - pct}%`, maxWidth: `${Math.max(16, pct)}%` }
              : { left: `${pct}%`, maxWidth: `${Math.max(16, 100 - pct)}%` };
            return (
              <div
                key={j.id}
                className="absolute flex h-[26px] items-center gap-1.5 overflow-hidden rounded border px-2 font-mono text-[10.5px] whitespace-nowrap"
                style={{
                  top: li * LANE_H,
                  ...pos,
                  background: `${color}1c`,
                  borderColor: `${color}55`,
                  color,
                }}
                title={`${j.name} · ${j.cadence} · ${human}`}
              >
                {/* En <md las etiquetas se pisaban entre bloques (375px):
                    queda solo el dot de color + el title como tooltip. */}
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
                <span className="hidden truncate md:inline">{j.name}</span>
                <small className="hidden shrink-0 font-mono opacity-60 md:inline">{human}</small>
              </div>
            );
          }),
        )}
      </div>
      <div className="mt-4 flex flex-wrap gap-4 font-mono text-[10px] text-muted-foreground">
        {sourcesPresent.map((src) => (
          <span key={src} className="inline-flex items-center gap-1.5">
            <i
              className="inline-block h-2 w-2 rounded-sm"
              style={{ background: SOURCE_COLORS[src] ?? "#9aa3b0" }}
            />
            {SOURCE_LABELS[src] ?? src} · {inWindow.filter((j) => j.source === src).length}
          </span>
        ))}
      </div>
    </div>
  );
}

function CronJobRow({ job }: { job: CronJob }) {
  const color = SOURCE_COLORS[job.source] ?? "#9aa3b0";
  const label = SOURCE_LABELS[job.source] ?? job.source;

  const nextRunHuman = (() => {
    if (!job.nextRunAtMs) return null;
    const ms = job.nextRunAtMs - Date.now();
    if (ms < 0) return "atrasada";
    const mins = Math.floor(ms / 60_000);
    if (mins < 60) return `en ${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `en ${hrs}h ${mins % 60}m`;
    const days = Math.floor(hrs / 24);
    return `en ${days}d`;
  })();

  return (
    <div
      className="grid grid-cols-12 items-center gap-3 border-b px-4 py-3 text-xs last:border-b-0"
      style={{ borderColor: "var(--line)" }}
    >
      <div className="col-span-12 flex min-w-0 items-center gap-2 md:col-span-5">
        <span
          aria-hidden
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{
            background: job.enabled ? color : "rgba(255,255,255,0.18)",
            boxShadow: job.enabled ? `0 0 6px ${color}` : undefined,
          }}
        />
        <span className="truncate text-[13px] font-medium" title={job.name}>
          {job.name}
        </span>
        <span
          className="shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-medium tracking-wider uppercase"
          style={{ background: `${color}1c`, color, borderColor: `${color}55` }}
        >
          {label}
        </span>
      </div>
      <div
        className="col-span-6 truncate font-mono text-[11px] text-muted-foreground md:col-span-3"
        title={job.cadence}
      >
        {job.cadence}
      </div>
      <div className="col-span-6 text-muted-foreground md:col-span-2">
        {nextRunHuman ? (
          <>
            <span className="mr-1 font-mono text-[9px] tracking-wider uppercase">próx</span>
            <span className="font-mono text-[11px]">{nextRunHuman}</span>
          </>
        ) : null}
      </div>
      <div className="col-span-12 flex md:col-span-2 md:justify-end">
        {job.lastRunStatus === "ok" ? (
          <span
            className="inline-flex items-center gap-1 text-[11px]"
            style={{ color: "var(--ok)" }}
          >
            <CheckCircle2 className="h-3 w-3" /> ok
          </span>
        ) : job.lastRunStatus === "failed" ? (
          <span className="inline-flex items-center gap-1 text-[11px] text-red-400">
            <XCircle className="h-3 w-3" /> falló
          </span>
        ) : job.enabled ? (
          <span className="font-mono text-[9px] tracking-wider text-muted-foreground/60 uppercase">
            activa
          </span>
        ) : (
          <span className="font-mono text-[9px] tracking-wider text-muted-foreground/60 uppercase">
            apagada
          </span>
        )}
      </div>
    </div>
  );
}
