/**
 * /guardian — Guardián Imperial.
 *
 * Página de seguridad/privacidad pensada para quien construye con IA pero NO
 * sabe (ni necesita saber) de ciberseguridad. Cada hallazgo se explica con
 * analogías, sin jerga, y siempre dice "qué hacer".
 *
 * Lee `liveData.guardian` (lo escribe scripts/guardian-scan.ts). Si todavía no
 * corriste el scanner, cae al reporte de DEMO para que la página se vea completa.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck,
  KeyRound,
  GitBranch,
  Lock,
  Users,
  Share2,
  EyeOff,
  PackageCheck,
  ChevronDown,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Terminal,
} from "lucide-react";
import { useLiveData } from "@/lib/use-live-data";
import { ContentPage } from "@/components/jarvis/stage";
import { GuardianShield } from "@/components/guardian-shield";
import {
  gradeFor,
  type GuardianReport,
  type GuardianCheck,
  type GuardianStatus,
} from "@/lib/guardian/types";
import { DEMO_GUARDIAN } from "@/lib/guardian/demo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/guardian")({
  head: () => ({
    meta: [
      { title: "Guardián — Motor Agéntico" },
      {
        name: "description",
        content: "Revisión de seguridad y privacidad de tu entorno de IA, en lenguaje sencillo.",
      },
    ],
  }),
  component: GuardianPage,
});

const CATEGORY_ICONS: Record<GuardianCheck["category"], any> = {
  secretos: KeyRound,
  git: GitBranch,
  credenciales: Lock,
  acceso: Users,
  egreso: Share2,
  privacidad: EyeOff,
  origen: PackageCheck,
};

const STATUS_META: Record<
  GuardianStatus,
  { label: string; cls: string; icon: any; dot: string }
> = {
  ok: {
    label: "En orden",
    cls: "text-emerald-500 border-emerald-500/30 bg-emerald-500/10",
    icon: CheckCircle2,
    dot: "bg-emerald-500",
  },
  warn: {
    label: "Atención",
    cls: "text-amber-500 border-amber-500/30 bg-amber-500/10",
    icon: AlertTriangle,
    dot: "bg-amber-500",
  },
  danger: {
    label: "Importante",
    cls: "text-red-500 border-red-500/30 bg-red-500/10",
    icon: ShieldAlert,
    dot: "bg-red-500",
  },
  skipped: {
    label: "Sin revisar",
    cls: "text-muted-foreground border-border bg-muted/30",
    icon: EyeOff,
    dot: "bg-muted-foreground",
  },
};

function GuardianPage() {
  const ld = useLiveData();
  const report: GuardianReport = (ld?.guardian as GuardianReport) ?? DEMO_GUARDIAN;
  const isDemo = report.isExample === true || !ld?.guardian;
  const { grade, tone, line } = gradeFor(report.score);
  const history = report.history ?? [];

  // Orden: primero lo más urgente (danger → warn → ok → skipped).
  const order: Record<GuardianStatus, number> = { danger: 0, warn: 1, ok: 2, skipped: 3 };
  const checks = [...report.checks].sort((a, b) => order[a.status] - order[b.status]);

  return (
    <ContentPage>
    <div className="max-w-[1100px]">
      {/* ---- Encabezado ---- */}
      <header className="mb-8">
        <div className="mb-2 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />
          <span>Guardián Imperial</span>
          {isDemo && (
            <span
              title="Reporte de demo. Corre `bun run guardian` para revisar tu entorno real."
              className="rounded-full px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.18em]"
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
        <h1 className="text-4xl font-semibold tracking-tight">Tu muralla, revisada</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Motor ya mira tus proyectos, memorias y conexiones. El Guardián usa eso mismo para avisarte
          si dejaste alguna puerta abierta — explicado en simple, sin tecnicismos. Todo se queda en tu
          máquina.
        </p>
      </header>

      {/* ---- Hero: escudo + veredicto + conteos ---- */}
      <section className="mb-10 grid grid-cols-1 items-center gap-8 rounded-2xl border border-border bg-card p-6 md:grid-cols-[auto_1fr] md:p-8">
        <div className="mx-auto">
          <GuardianShield score={report.score} tone={tone} />
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            Veredicto del Guardián
          </div>
          <div
            className="mt-1 text-3xl font-semibold tracking-tight"
            style={{ fontFamily: "var(--font-pixel)" }}
          >
            {grade}
          </div>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">{line}</p>

          <div className="mt-5 grid grid-cols-3 gap-3 max-w-md">
            <Tally n={report.summary.danger} label="Importantes" dot="bg-red-500" />
            <Tally n={report.summary.warn} label="Atención" dot="bg-amber-500" />
            <Tally n={report.summary.ok} label="En orden" dot="bg-emerald-500" />
          </div>

          {history.length >= 2 && <ScoreTrend history={history} tone={tone} />}

          {isDemo && (
            <div className="mt-5 flex items-start gap-2 rounded-lg border border-border bg-background/60 p-3 text-xs text-muted-foreground">
              <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: "var(--gold)" }} />
              <span>
                Estás viendo un ejemplo. Para revisar tu entorno real corre{" "}
                <code className="text-foreground/80">bun run guardian</code> y recarga la página.
              </span>
            </div>
          )}
        </div>
      </section>

      {/* ---- Lista de chequeos ---- */}
      <div className="mb-3 text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
        Lo que revisé · {checks.length} chequeos
      </div>
      <div className="space-y-3">
        {checks.map((check, i) => (
          <CheckCard key={check.id} check={check} index={i} />
        ))}
      </div>

      <p className="mt-8 text-center text-xs text-muted-foreground/70">
        El Guardián solo lee y aconseja — nunca toca ni cambia tus archivos.
      </p>
    </div>
    </ContentPage>
  );
}

function Tally({ n, label, dot }: { n: number; label: string; dot: string }) {
  return (
    <div className="rounded-lg border border-border bg-background/50 px-3 py-2.5">
      <div className="flex items-center gap-1.5">
        <span className={cn("h-2 w-2 rounded-full", dot)} />
        <span className="text-2xl font-semibold tabular-nums leading-none">{n}</span>
      </div>
      <div className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
    </div>
  );
}

function ScoreTrend({
  history,
  tone,
}: {
  history: { date: string; score: number }[];
  tone: string;
}) {
  const pts = history.slice(-14);
  const color =
    tone === "good" ? "#7fce82" : tone === "danger" ? "#e06e5a" : tone === "warn" ? "#f5b446" : "var(--gold)";
  const w = 260;
  const h = 44;
  const xs = (i: number) => (pts.length === 1 ? w / 2 : (i / (pts.length - 1)) * w);
  const ys = (s: number) => h - 4 - (s / 100) * (h - 8);
  const line = pts.map((p, i) => `${xs(i)},${ys(p.score)}`).join(" ");
  const first = pts[0].score;
  const last = pts[pts.length - 1].score;
  const delta = last - first;

  return (
    <div className="mt-5 max-w-md rounded-lg border border-border bg-background/40 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Tu score en el tiempo
        </span>
        <span
          className={cn(
            "text-[11px] font-medium tabular-nums",
            delta > 0 ? "text-emerald-500" : delta < 0 ? "text-red-500" : "text-muted-foreground",
          )}
        >
          {delta > 0 ? "▲" : delta < 0 ? "▼" : "•"} {delta > 0 ? "+" : ""}
          {delta} pts
        </span>
      </div>
      <svg width="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="block">
        <polyline
          points={line}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {pts.map((p, i) => (
          <circle key={i} cx={xs(i)} cy={ys(p.score)} r={i === pts.length - 1 ? 3 : 1.6} fill={color} />
        ))}
      </svg>
    </div>
  );
}

function CheckCard({ check, index }: { check: GuardianCheck; index: number }) {
  const [open, setOpen] = useState(check.status === "danger");
  const Icon = CATEGORY_ICONS[check.category];
  const sm = STATUS_META[check.status];
  const StatusIcon = sm.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.05, 0.3), duration: 0.3 }}
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-4 p-4 text-left transition-colors hover:bg-accent/30"
        aria-expanded={open}
      >
        <span
          className={cn(
            "grid h-10 w-10 shrink-0 place-items-center rounded-lg border",
            sm.cls,
          )}
        >
          <Icon className="h-5 w-5" />
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold">{check.title}</span>
            {check.found > 0 && (
              <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
                {check.found}
              </span>
            )}
          </span>
          <span className="mt-0.5 line-clamp-1 block text-xs text-muted-foreground">
            {check.plain}
          </span>
        </span>

        <span
          className={cn(
            "hidden shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium sm:inline-flex",
            sm.cls,
          )}
        >
          <StatusIcon className="h-3.5 w-3.5" />
          {sm.label}
        </span>

        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
          >
            <div className="border-t border-border px-4 pb-4 pt-4">
              <div className="grid gap-4 md:grid-cols-2">
                <Field title="Por qué importa">{check.why}</Field>
                <Field title="Cómo lo arreglas" accent>
                  {check.fix}
                </Field>
              </div>

              {check.items.length > 0 && (
                <div className="mt-4">
                  <div className="mb-2 text-[10px] uppercase tracking-wider text-muted-foreground">
                    Lo que encontré
                  </div>
                  <div className="space-y-1.5">
                    {check.items.map((it, k) => {
                      const itStatus = it.status ?? check.status;
                      return (
                        <div
                          key={k}
                          className="flex items-start gap-2.5 rounded-lg border border-border bg-background/50 px-3 py-2"
                        >
                          <span
                            className={cn(
                              "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                              STATUS_META[itStatus].dot,
                            )}
                          />
                          <div className="min-w-0">
                            <div className="truncate font-mono text-xs text-foreground/90">
                              {it.label}
                            </div>
                            {it.detail && (
                              <div className="text-[11px] text-muted-foreground">{it.detail}</div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function Field({
  title,
  children,
  accent,
}: {
  title: string;
  children: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border p-3",
        accent ? "border-[var(--gold)]/25 bg-[var(--gold)]/5" : "border-border bg-background/40",
      )}
    >
      <div
        className={cn(
          "mb-1 text-[10px] uppercase tracking-wider",
          accent ? "text-[var(--gold)]" : "text-muted-foreground",
        )}
      >
        {title}
      </div>
      <p className="text-[13px] leading-relaxed text-foreground/85">{children}</p>
    </div>
  );
}
