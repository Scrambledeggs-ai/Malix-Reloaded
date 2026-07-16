import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { StatusPill } from "@/components/status-pill";
import type { Workspace } from "@/lib/mock-data";
import { Folder, GitBranch, Sparkles, Database, Lock, ArrowRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import claudeLogo from "@/assets/claude-logo.webp";
import { useLiveData } from "@/lib/use-live-data";
import { translateTagline } from "@/lib/translate-tagline";
import { ContentPage } from "@/components/jarvis/stage";
import { HudCard, DHead, DSub } from "@/components/jarvis/hud";
import { PLAN_OPTIONS, usePlanOverride } from "@/lib/plan-override";

// Deriva workspaces de ld.recentProjects. Recibe ld como parámetro (nada de
// globals de módulo mutados en render — regla v2). Solo name/path se muestran
// en esta vista; el resto del shape Workspace se rellena honesto (vacío/0).
function buildWorkspacesFromLive(ld: any): Workspace[] {
  const projects = ld?.recentProjects;
  if (!Array.isArray(projects)) return [];
  return projects.map((p: any): Workspace => {
    const path = String(p?.displayName ?? p?.key ?? "—");
    // Split en ambos separadores: la data de un miembro Windows trae
    // backslashes (C:\Users\operator\…).
    const segments = path.split(/[\\/]/).filter(Boolean);
    const shortName = segments.slice(-2).join("/") || path;
    return {
      id: String(p?.key ?? ""),
      name: shortName,
      path,
      claudeMdStatus: "needs review",
      lastRun: String(p?.lastActiveAgo ?? "—"),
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

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Configuración — Motor Agéntico" },
      {
        name: "description",
        content:
          "Configuración de solo lectura: carpetas de workspace, skills, memoria e integraciones de Claude Code.",
      },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const ld = useLiveData();
  // Gate de honestidad + anti-flash: el placeholder EMPTY de useLiveData trae
  // isExample:true durante el fetch inicial, así que sin `!__loading` el badge
  // DATOS DEMO parpadea antes de que llegue la data real (mismo patrón que el
  // home). Un example file genuino (isExample sin __loading) sí lo muestra.
  const isDemoData = ld?.isExample === true && ld?.__loading !== true;
  const workspaces = buildWorkspacesFromLive(ld);
  const integrations: any[] = Array.isArray(ld?.integrations) ? ld.integrations : [];

  return (
    <ContentPage>
      <div className="mb-2 inline-flex items-center gap-2">
        <span className="eyebrow">// configuración</span>
        {isDemoData && (
          <span
            title="Datos de demo incluidos en el repo. Corre `bun run scripts/aggregate.ts` para poblar con tu actividad real de ~/.claude/."
            className="rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-[0.18em] uppercase"
            style={{
              background: "rgba(251, 191, 36, 0.14)",
              color: "#fbbf24",
              borderColor: "rgba(251, 191, 36, 0.3)",
            }}
          >
            DATOS DEMO
          </span>
        )}
      </div>
      <PageHeader
        title="Configuración"
        description="Fuentes de solo lectura. La edición pasa en tu shell, no aquí."
        actions={
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            <Lock className="h-3 w-3" /> solo lectura
          </span>
        }
      />

      {/* Única acción de escritura de la vista: delega al wizard (/setup). */}
      <Link
        to="/setup"
        className="j-card-corner group relative mb-6 flex items-center justify-between gap-3 overflow-hidden rounded-[10px] border px-4 py-4 backdrop-blur-[3px] transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-gold hover:shadow-[0_6px_24px_rgba(245,179,1,0.14)]"
        style={{
          background: "var(--hud-panel)",
          borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
          backgroundImage:
            "radial-gradient(120% 80% at 0% 0%, rgba(255,138,61,0.12), transparent 60%)",
        }}
      >
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 w-[3px]"
          style={{ background: "var(--hud-orange)" }}
        />
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center">
            <img src={claudeLogo} alt="" width={32} height={32} className="drop-shadow" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-[13px] font-bold uppercase tracking-[0.12em] text-gold">
              Volver a correr el wizard
            </div>
            <div className="mt-0.5 font-mono text-[10.5px] text-muted-foreground">
              Re-detectar herramientas, cambiar rutas, ajustar cadencia del Sueño y valor de tu
              tiempo.
            </div>
          </div>
        </div>
        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-all group-hover:translate-x-0.5 group-hover:text-gold" />
      </Link>

      {/* Plan de Claude corregible: el Motor lo ADIVINA por volumen de
          mensajes y a usuarios intensivos de Max 5x los puede leer como
          Max 20x (queja real de la comunidad). Acá el operador fija el suyo;
          topbar, ventanas de uso y gasto convergen en vivo. */}
      <PlanSelector detectedPlan={ld?.subscriptions?.claude?.plan} />

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Group title="Carpetas de workspace" icon={Folder} accent="gold">
          {workspaces.length === 0 ? (
            <EmptyNote>No se detectaron workspaces. Vuelve a correr el aggregator.</EmptyNote>
          ) : (
            workspaces.map((w) => <Row key={w.id} label={w.name} value={w.path} />)
          )}
        </Group>

        <Group title="Carpetas de skills" icon={Sparkles} accent="blue">
          <Row label="Skills globales" value="~/.claude/skills" />
          {workspaces.length === 0 && (
            <EmptyNote>
              Las carpetas de skills por workspace aparecerán aquí cuando el aggregator las emita.
            </EmptyNote>
          )}
        </Group>

        <Group title="Carpetas de memoria" icon={Database} accent="pink">
          <Row
            label="Memoria local de trabajo"
            value="<workspace>/CLAUDE.md, decisions.md, todo.md"
          />
          {/* '(planeado)' es gate de honestidad: el archivo externo aún NO está conectado */}
          <Row label="Archivo (planeado)" value="Pinecone · Obsidian" />
        </Group>

        <Group title="Repositorios git" icon={GitBranch} accent="yellow">
          {workspaces.length === 0 ? (
            <EmptyNote>No se detectaron repos git.</EmptyNote>
          ) : (
            workspaces
              .slice(0, 6)
              .map((w) => <Row key={w.id} label={w.name} value={`${w.path}/.git`} />)
          )}
        </Group>
      </div>

      <HudCard interactive={false} accent="gold" className="!px-4 !py-3.5">
        <DHead>Integraciones</DHead>
        <DSub>detectadas por el aggregator</DSub>
        {integrations.length === 0 ? (
          <EmptyNote>
            No se detectaron integraciones. Vuelve a correr el aggregator después de iniciar sesión
            en Pinecone, Obsidian u otras herramientas.
          </EmptyNote>
        ) : (
          integrations.map((it: any) => (
            <Integration
              key={it.name}
              name={it.name}
              desc={translateTagline(it.tagline) ?? "conectado"}
              // 'missing' se muestra visible a propósito: no ocultamos
              // integraciones desconectadas (honestidad).
              status={it.connected ? "active" : "missing"}
            />
          ))
        )}
      </HudCard>
    </ContentPage>
  );
}

/* Selector del plan de Claude: "Auto" usa la detección del aggregator;
   elegir un plan lo fija en localStorage (motor-agentico.plan-override.v1)
   y corrige nombre, límites de las ventanas y precio default en todo el
   Motor. Los números de USO siguen siendo la medición real. */
function PlanSelector({ detectedPlan }: { detectedPlan?: string }) {
  const { override, setPlan } = usePlanOverride();
  const options: { value: string; label: string }[] = [
    { value: "", label: detectedPlan ? `Auto · ${detectedPlan}` : "Auto (detectado)" },
    ...PLAN_OPTIONS.map((p) => ({ value: p, label: p.replace("Claude ", "") })),
  ];
  return (
    <HudCard interactive={false} accent="gold" className="mb-6 !px-4 !py-3.5">
      <DHead>Plan de Claude</DHead>
      <DSub>
        {override
          ? "fijado por ti — los límites y el precio usan este plan"
          : "detectado por volumen de mensajes (estimación) — corrígelo si no es el tuyo"}
      </DSub>
      <div className="mt-2 flex flex-wrap items-center gap-1.5" role="radiogroup">
        {options.map((o) => {
          const active = override === o.value;
          return (
            <button
              key={o.value || "auto"}
              role="radio"
              aria-checked={active}
              onClick={() => setPlan(o.value)}
              className="rounded-full border px-3 py-1.5 font-mono text-[10.5px] tracking-wider uppercase transition-colors"
              style={
                active
                  ? {
                      background: "color-mix(in oklab, var(--gold) 18%, transparent)",
                      borderColor: "var(--gold)",
                      color: "var(--gold)",
                    }
                  : { borderColor: "var(--line)", color: "var(--muted-foreground)" }
              }
            >
              {o.label}
            </button>
          );
        })}
      </div>
      <p className="mt-2 font-mono text-[10px] leading-relaxed text-muted-foreground">
        Cambia solo las etiquetas y los límites del plan — tu uso medido no se toca. El precio
        exacto lo puedes afinar con el lápiz en Costo.
      </p>
    </HudCard>
  );
}

function Group({
  title,
  icon: Icon,
  accent,
  children,
}: {
  title: string;
  icon: LucideIcon;
  accent?: "gold" | "pink" | "orange" | "blue" | "yellow" | "green";
  children: ReactNode;
}) {
  return (
    <HudCard interactive={false} accent={accent} className="!px-4 !py-3.5">
      <DHead icon={<Icon className="inline h-3.5 w-3.5 -translate-y-px" aria-hidden />}>
        {title}
      </DHead>
      <div>{children}</div>
    </HudCard>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div
      className="flex items-center justify-between gap-3 border-b py-2 last:border-b-0"
      style={{ borderColor: "var(--line)" }}
    >
      <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <span className="truncate font-mono text-[11px] text-gold-hi" title={value}>
        {value}
      </span>
    </div>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return <div className="py-3 font-mono text-[11px] text-muted-foreground">{children}</div>;
}

function Integration({ name, desc, status }: { name: string; desc: string; status: string }) {
  return (
    <div
      className="flex items-center justify-between gap-3 border-b py-2.5 last:border-b-0"
      style={{ borderColor: "var(--line)" }}
    >
      <div className="min-w-0">
        <div className="truncate font-display text-[13px] font-semibold tracking-wide">{name}</div>
        <div className="truncate font-mono text-[10px] text-muted-foreground">{desc}</div>
      </div>
      <StatusPill status={status} />
    </div>
  );
}
