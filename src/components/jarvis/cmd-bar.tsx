/*
 * CmdBar — command bar inferior del shell JARVIS (handoff .cmdbar):
 * prompt + ticker de señales + stats de sistema.
 *
 * Honestidad: TODOS los segmentos del ticker y los stats salen de data
 * real y se omiten si no existen. El "CPU 14% · MEM 38%" del prototipo
 * NO se porta (era decorativo): en su lugar va la verdad del producto
 * (modo local, cero telemetría) + la frescura real del último escaneo.
 */
import { useLiveData } from "@/lib/use-live-data";
import { validPrescriptionCount } from "@/components/dream/dream-data";
import { useStreak } from "@/lib/streak";
import { dreamAgeDays } from "@/components/dream/dream-data";

/* "hace Xm/h/d" desde un timestamp ISO; null si no es parseable (en cuyo
   caso el caller omite el segmento — nunca una hora inventada). */
function agoEs(iso: string | undefined): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const mins = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (mins < 60) return `hace ${mins}m`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `hace ${hours}h`;
  return `hace ${Math.round(hours / 24)}d`;
}

/* Actividad 7d real: suma de daily[].messages (últimos 7 buckets). Regla
   del contrato v1: derivar de daily[], NUNCA de summary.messagesLast7d
   (ese es el contador de rate-limit de Claude Max). */
function messages7d(ld: any): number {
  const daily = Array.isArray(ld?.daily) ? ld.daily : [];
  return daily.slice(-7).reduce((acc: number, d: any) => acc + (Number(d?.messages) || 0), 0);
}

export function JarvisCmdBar() {
  const ld = useLiveData();
  /* useStreak es post-mount (effect + estado inicial 0) — SSR-safe. */
  const streak = useStreak();
  const loading = ld?.__loading === true;
  const demo = ld?.isExample === true;

  const segments: string[] = [];
  if (!loading && !demo) {
    const dreamCount = validPrescriptionCount(ld?.dream?.prescriptions);
    if (dreamCount > 0) {
      /* Sin "OK" (salud inventada); si el dream tiene más de 1 día, la
         fecha real de generación va a la vista — nunca frescura falsa. */
      const dreamAge = dreamAgeDays(ld?.dream?.generatedAt);
      const dreamFecha =
        dreamAge !== null && dreamAge > 1
          ? new Date(ld.dream.generatedAt).toLocaleDateString("es", {
              day: "numeric",
              month: "short",
            })
          : null;
      segments.push(
        `SUEÑO${dreamFecha ? ` (${dreamFecha})` : ""} · ${dreamCount} prescripcion${dreamCount === 1 ? "" : "es"}`,
      );
    }
    const stale = ld?.memory?.stats?.stale;
    if (Number.isFinite(stale) && stale > 0) {
      segments.push(`MEMORIA · ${stale} obsoleta${stale === 1 ? "" : "s"}`);
    }
    if (streak >= 1) {
      segments.push(`RACHA ${streak}D`);
    }
    const turns = messages7d(ld);
    if (turns > 0) {
      segments.push(`ACTIVIDAD · ${turns.toLocaleString("es")} turnos 7d`);
    }
    const projects = ld?.summary?.projectsTracked;
    if (Number.isFinite(projects) && projects > 0) {
      segments.push(`${projects} proyecto${projects === 1 ? "" : "s"} bajo vigilancia`);
    }
  }
  segments.push("100% LOCAL · 0 DATOS SALEN DE TU MÁQUINA");

  const scanned = !demo && !loading ? agoEs(ld?.generatedAt) : null;

  return (
    <footer
      className="fixed inset-x-0 bottom-0 z-40 hidden h-11 items-center gap-3.5 border-t px-5 font-mono text-[11px] tracking-wider text-muted-foreground md:flex"
      style={{
        borderColor: "var(--line)",
        background: "linear-gradient(0deg, rgba(10,8,2,0.9), transparent)",
      }}
    >
      <span className="text-gold">motor@imperio ❯</span>
      <span className="j-ticker" aria-hidden>
        <span>{segments.join("  ·  ")} · </span>
      </span>
      <span className="shrink-0">
        {scanned ? `ESCANEO ${scanned.toUpperCase()} · ` : ""}NET ◍ LOCAL · 0 TELEMETRÍA
      </span>
    </footer>
  );
}
