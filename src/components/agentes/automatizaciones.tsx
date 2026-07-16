/*
 * Automatizaciones — tareas agendadas detectadas por el aggregator
 * (Cowork, Codex, ~/.claude/tasks/, cron del Sueño de Motor).
 *
 * Contrato (mapa-index-home §24):
 *  - Badge por fuente: cowork naranja / codex esmeralda / motor-agentico
 *    violeta (label "Motor") / claude azul.
 *  - lastRun viene en EN del aggregator ("13h ago" / "never") → translateAgo.
 *  - Estados: success ok verde / failed falló rojo / pending pendiente ámbar;
 *    un status desconocido se muestra tal cual con reloj ámbar (fallback).
 *  - Empty state con las 3 vías concretas.
 */
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { useLiveData } from "@/lib/use-live-data";
import { EmptyCard, SectionHead, translateAgo } from "./util";

type AutomationRow = {
  name: string;
  cadence: string;
  lastRun: string;
  nextRun: string;
  status: "success" | "failed" | "pending" | string;
  source?: "cowork" | "codex" | "claude" | "motor-agentico";
  meta?: string;
};

export function Automatizaciones() {
  const ld = useLiveData();
  const automations: AutomationRow[] = Array.isArray(ld?.automations) ? ld.automations : [];

  // Mientras live-data carga no afirmamos "no detectamos" (anti-flash,
  // mismo gate __loading que suprime el badge DEMO en el topbar).
  if (ld?.__loading === true) return null;

  return (
    <section>
      <SectionHead
        eyebrow="automatizaciones"
        title="Tareas agendadas"
        description="Skills que corren solas en horarios fijos — como un cron de IA. Útil para análisis nocturno, briefings de la mañana, reportes semanales que no quieres olvidar disparar."
      />
      {automations.length === 0 ? (
        <EmptyCard>
          No detectamos automatizaciones — configura tareas en Cowork, automations en Codex, o
          agrega tasks a <code className="text-foreground/80">~/.claude/tasks/</code>.
        </EmptyCard>
      ) : (
        <div
          className="overflow-hidden rounded-[10px] border backdrop-blur-[3px]"
          style={{
            background: "var(--hud-panel)",
            borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
          }}
        >
          {automations.map((a) => (
            <div
              key={a.name}
              className="grid grid-cols-12 items-center gap-3 border-b px-4 py-3 text-xs last:border-b-0"
              style={{ borderColor: "var(--line)" }}
            >
              <div className="col-span-12 flex min-w-0 items-center gap-2 md:col-span-4">
                <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate text-[13px] font-medium">{a.name}</span>
                {a.source && (
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9px] font-medium tracking-wider uppercase ${
                      a.source === "cowork"
                        ? "bg-orange-500/15 text-orange-400"
                        : a.source === "codex"
                          ? "bg-emerald-500/15 text-emerald-400"
                          : a.source === "motor-agentico"
                            ? "bg-violet-500/15 text-violet-400"
                            : "bg-blue-500/15 text-blue-400"
                    }`}
                  >
                    {a.source === "motor-agentico" ? "Motor" : a.source}
                  </span>
                )}
              </div>
              <div className="col-span-6 font-mono text-[11px] text-muted-foreground md:col-span-3">
                {a.cadence}
              </div>
              <div className="col-span-6 text-muted-foreground md:col-span-2">
                último: {translateAgo(a.lastRun)}
              </div>
              <div className="col-span-6 text-muted-foreground md:col-span-2">
                próximo: {a.nextRun}
              </div>
              <div className="col-span-6 flex md:col-span-1 md:justify-end">
                {a.status === "success" ? (
                  <span
                    className="inline-flex items-center gap-1 text-[11px]"
                    style={{ color: "var(--ok)" }}
                  >
                    <CheckCircle2 className="h-3 w-3" /> ok
                  </span>
                ) : a.status === "failed" ? (
                  <span className="inline-flex items-center gap-1 text-[11px] text-red-400">
                    <XCircle className="h-3 w-3" /> falló
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] text-amber-400">
                    <Clock className="h-3 w-3" /> {a.status === "pending" ? "pendiente" : a.status}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
