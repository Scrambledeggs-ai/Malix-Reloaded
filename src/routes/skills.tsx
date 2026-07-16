/*
 * /skills v2 JARVIS — todo lo de v1 (hero contador, tiempo ahorrado, chart
 * por categoría, filtros, cards agrupadas, empty states, badge DATOS DEMO)
 * + las secciones que se mudan del home: "Tus skills" (top cards, §20),
 * Calibración de ROI (§12) y Skills recomendadas (§26).
 *
 * Sin variables a nivel de módulo mutadas en render: la data vive en consts
 * del componente derivadas de useLiveData() (React Query dedupea el fetch).
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { Clock, DollarSign, RotateCcw } from "lucide-react";
import { skillCategories } from "@/lib/mock-data";
import { useTimeSaved, runsIn, formatHours, type Period } from "@/lib/time-saved";
import { useLiveData } from "@/lib/use-live-data";
import { ContentPage } from "@/components/jarvis/stage";
import { ProductivityGoals } from "@/components/malix-features";
import { HudTag } from "@/components/jarvis/hud";
import {
  buildSkillsFromLive,
  deriveTopSkills,
  agoEs,
  periodWordEs,
  categoryIcons,
  CATEGORY_LABELS,
  STATUS_LABELS,
  SCOPE_LABELS,
} from "@/components/skills/skills-lib";
import { TusSkillsSection } from "@/components/skills/top-skills";
import { CalibracionRoi } from "@/components/skills/calibracion-roi";
import { SkillsRecomendadas, type SkillRecommendation } from "@/components/skills/recomendadas";

/* Helpers a nivel de módulo declarados ANTES de su uso (regla del
   code-split de TanStack Router). */

const PERIOD_ES: Record<Period, string> = { day: "día", week: "semana", month: "mes" };

function FilterChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
        active
          ? "border-gold bg-gold text-background"
          : "text-muted-foreground hover:text-foreground"
      }`}
      style={active ? undefined : { borderColor: "var(--line)" }}
    >
      {label}
    </button>
  );
}

function StatMini({ label, value }: { label: string; value: string }) {
  return (
    <div
      className="rounded-md border px-2 py-1.5"
      style={{ borderColor: "var(--line)", background: "rgba(0,0,0,0.3)" }}
    >
      <HudTag>{label}</HudTag>
      <div className="font-display text-xs font-bold tabular-nums text-foreground">{value}</div>
    </div>
  );
}

function DemoBadge() {
  return (
    <span
      title="Datos de demo incluidos en el repo. Corre `bun run aggregate` para poblar con tu actividad real de ~/.claude/."
      className="rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-[0.18em]"
      style={{
        background: "color-mix(in oklab, var(--gold) 14%, transparent)",
        color: "var(--gold-hi)",
        borderColor: "color-mix(in oklab, var(--gold) 30%, transparent)",
      }}
    >
      DATOS DEMO
    </span>
  );
}

export const Route = createFileRoute("/skills")({
  head: () => ({
    meta: [
      { title: "Skills — Motor Agéntico" },
      {
        name: "description",
        content:
          "Mapa visual de cada skill de Claude Code, agrupado por categoría y ordenado por uso.",
      },
    ],
  }),
  component: SkillsPage,
});

function SkillsPage() {
  const ld = useLiveData();
  // Gate de honestidad: el badge DEMO solo con data real de ejemplo, nunca
  // durante el placeholder __loading del primer fetch.
  const isDemoData = ld?.isExample === true && !ld?.__loading;
  const skills = buildSkillsFromLive(ld);
  const topSkills = deriveTopSkills(ld);
  const hasAnySkills = skills.length > 0;
  const recommended: SkillRecommendation[] = Array.isArray(ld?.skills?.recommended)
    ? ld.skills.recommended
    : [];

  const [filter, setFilter] = useState<string>("all");
  const [period, setPeriod] = useState<Period>("week");
  const { minutesFor, setMinutesFor, rate, setRate, resetAll } = useTimeSaved();

  const filtered = filter === "all" ? skills : skills.filter((s) => s.category === filter);
  const totalUses = skills.reduce((a, s) => a + s.uses, 0);

  // Totales de tiempo ahorrado sobre la lista VIVA (no los sampleSkills de
  // time-saved.totals()). minutesFor lee la calibración de localStorage.
  // ROI SIEMPRE sobre uses7d (runsIn asume ventana de 7 días) — s.uses es el
  // total histórico y solo sirve para display; usarlo acá fabrica ahorro.
  const t = (() => {
    let mins = 0;
    for (const s of skills) mins += minutesFor(s.name) * runsIn(s.uses7d, period);
    return { minutes: mins, dollars: (mins / 60) * rate };
  })();

  // byCategory y topSavers se computan directo en render (sin useMemo):
  // fix consciente de la trampa v1 — los useMemo con deps incompletas
  // ([ld] / [minutesFor, rate, period] sin skills) dejaban el chart vacío
  // en carga directa y los top savers stale al llegar live-data.
  const byCategory = skillCategories.map((c) => ({
    name: c,
    uses: skills.filter((s) => s.category === c).reduce((a, s) => a + s.uses, 0),
    count: skills.filter((s) => s.category === c).length,
  }));

  const topSavers = skills
    .map((s) => {
      const mins = minutesFor(s.name) * runsIn(s.uses7d, period);
      return { name: s.name, category: s.category, mins, dollars: (mins / 60) * rate };
    })
    .sort((a, b) => b.mins - a.mins)
    .slice(0, 6);

  return (
    <ContentPage wide>
      <div className="mx-auto max-w-[1400px]">
        {/* ---- Header HUD ---- */}
        <header className="mb-8">
          <div className="section-band">
            <div className="eyebrow">// skills</div>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="flex flex-wrap items-baseline gap-x-3 font-display text-4xl font-bold tracking-tight text-foreground">
                <span className="inline-flex items-baseline gap-x-2.5">
                  <span className="relative inline-flex h-2 w-2 translate-y-[-2px] self-center">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-ok shadow-[0_0_8px_rgba(54,217,138,0.8)]" />
                  </span>
                  <span className="tabular-nums">{skills.length}</span>
                </span>
                <span className="font-sans text-2xl font-normal text-muted-foreground">skills</span>
              </h1>
              <p className="mt-2 max-w-xl text-sm text-muted-foreground">
                Mapa de tus skills de Claude Code, agrupadas por categoría y ordenadas por uso.
              </p>
            </div>
            <div
              className="inline-flex shrink-0 items-center gap-2.5 rounded-full border px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em]"
              style={{ borderColor: "var(--line)", background: "var(--hud-panel)" }}
            >
              <span className="text-foreground/85">Skills</span>
              {isDemoData && <DemoBadge />}
              <span aria-hidden className="h-px w-4" style={{ background: "var(--line)" }} />
              <span className="tabular-nums text-muted-foreground">
                {totalUses.toLocaleString("es")} invocaciones
              </span>
            </div>
          </div>
        </header>

        {/* Malix: metas de productividad semanales */}
        <div className="mb-8 max-w-md">
          <ProductivityGoals liveData={ld} />
        </div>

        {/* ---- Empty state todo-o-nada: sin skills reales no se muestra
             ningún número (gate de honestidad crítico) ---- */}
        {!hasAnySkills && (
          <div
            className="mb-10 rounded-[10px] border border-dashed p-10 text-center text-[13px] text-muted-foreground"
            style={{ borderColor: "var(--line)" }}
          >
            No se detectaron skills todavía. Ejecuta cualquier{" "}
            <code className="text-gold-hi">/&lt;comando&gt;</code> en Claude Code (ej.{" "}
            <code className="text-gold-hi">/recall</code>,{" "}
            <code className="text-gold-hi">/wrap-up</code>) y re-ejecuta{" "}
            <code className="text-gold-hi">bun run aggregate</code> para empezar a registrar.
          </div>
        )}

        {hasAnySkills && (
          <>
            {/* ---- Tus skills (top cards, §20 del home) ---- */}
            <section className="mb-12">
              <div className="section-band">
                <div className="eyebrow">// tus skills</div>
              </div>
              <p className="mb-4 max-w-2xl text-[12px] text-muted-foreground">
                Skills son comandos reutilizables que ejecutan tareas repetitivas en Claude Code.
                Motor registra cada uso, mide cuánto tiempo te ahorró y convierte eso en dinero
                según tu tarifa por hora.
              </p>
              <TusSkillsSection
                skills={topSkills}
                period={period}
                minutesFor={minutesFor}
                rate={rate}
              />
            </section>

            {/* ---- Tiempo ahorrado (hero ROI) ---- */}
            <section
              className="j-card-corner relative mb-10 overflow-hidden rounded-[10px] border p-6 backdrop-blur-[3px] md:p-8"
              style={{
                borderColor: "color-mix(in oklab, var(--gold) 25%, transparent)",
                background: "var(--hud-panel)",
              }}
            >
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 w-[3px]"
                style={{ background: "var(--gold)" }}
              />
              <div
                aria-hidden
                className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full opacity-20 blur-3xl"
                style={{ background: "var(--gold)" }}
              />
              <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                <div>
                  <div className="mb-2 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" /> Tiempo ahorrado
                  </div>
                  <div className="flex flex-wrap items-baseline gap-3">
                    <div className="font-display text-5xl font-bold tabular-nums tracking-tight text-foreground">
                      {formatHours(t.minutes)}
                    </div>
                    <div className="font-display text-2xl font-bold tabular-nums text-gold">
                      ${Math.round(t.dollars).toLocaleString("es")}
                    </div>
                  </div>
                  <p className="mt-2 max-w-md text-xs text-muted-foreground">
                    Horas estimadas que Claude te quitó {periodWordEs(period)} — convertidas a tu
                    tarifa por hora.
                  </p>
                </div>

                <div className="flex flex-col items-start gap-3 md:items-end">
                  <div
                    className="inline-flex rounded-full border p-0.5"
                    style={{ borderColor: "var(--line)", background: "rgba(0,0,0,0.3)" }}
                  >
                    {(["day", "week", "month"] as Period[]).map((p) => (
                      <button
                        key={p}
                        onClick={() => setPeriod(p)}
                        className={`rounded-full px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                          period === p
                            ? "bg-gold text-background"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {PERIOD_ES[p]}
                      </button>
                    ))}
                  </div>
                  <div
                    className="flex items-center gap-2 rounded-full border py-1 pr-1 pl-3"
                    style={{ borderColor: "var(--line)", background: "rgba(0,0,0,0.3)" }}
                  >
                    <DollarSign className="h-3.5 w-3.5 text-muted-foreground" />
                    <input
                      type="number"
                      min={0}
                      value={rate}
                      onChange={(e) => setRate(Number(e.target.value))}
                      className="w-16 bg-transparent font-display text-sm font-bold tabular-nums outline-none"
                      aria-label="Tarifa por hora"
                    />
                    <span className="pr-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      / hora
                    </span>
                    <button
                      onClick={resetAll}
                      title="Restablecer todos los ajustes"
                      className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Top savers — proporción real contra el máximo del grupo */}
              <div className="relative mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {topSavers.map((s) => {
                  const max = topSavers[0]?.mins || 1;
                  return (
                    <div
                      key={s.name}
                      className="rounded-md border px-3 py-2.5"
                      style={{ borderColor: "var(--line)", background: "rgba(0,0,0,0.25)" }}
                    >
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-xs font-medium text-foreground">
                          {s.name}
                        </span>
                        <span className="font-display text-[11px] font-bold tabular-nums text-gold">
                          {formatHours(s.mins)}
                        </span>
                      </div>
                      <div className="h-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${(s.mins / max) * 100}%`,
                            background: "linear-gradient(90deg, var(--ok), var(--gold))",
                          }}
                        />
                      </div>
                      <div className="mt-1 font-mono text-[10px] tabular-nums text-muted-foreground">
                        ${Math.round(s.dollars).toLocaleString("es")} ·{" "}
                        {CATEGORY_LABELS[s.category] ?? s.category}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* ---- Calibración de ROI (§12 del home) — alimenta el KPI
                 héroe de /costo y el orbital de Vista ---- */}
            <section className="mb-12">
              <div className="section-band">
                <div className="eyebrow">// calibración de roi</div>
              </div>
              <CalibracionRoi
                skills={topSkills}
                rate={rate}
                setRate={setRate}
                minutesFor={minutesFor}
                setMinutesFor={setMinutesFor}
                period={period}
              />
            </section>

            {/* ---- Uso por categoría (chart) ---- */}
            <section
              className="j-card-corner relative mb-10 overflow-hidden rounded-[10px] border p-6 backdrop-blur-[3px]"
              style={{
                borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
                background: "var(--hud-panel)",
              }}
            >
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 w-[3px]"
                style={{ background: "var(--hud-blue)" }}
              />
              <div className="mb-5 flex items-baseline justify-between">
                <div>
                  <HudTag className="mb-1 block">Uso por categoría</HudTag>
                  <div className="font-display text-[15px] font-bold uppercase tracking-[0.12em] text-foreground">
                    Dónde sucede el trabajo
                  </div>
                </div>
              </div>
              <div className="-mx-2 h-44">
                <ResponsiveContainer>
                  <BarChart data={byCategory} margin={{ left: 0, top: 5, right: 8, bottom: 24 }}>
                    <CartesianGrid stroke="var(--line)" strokeDasharray="2 4" vertical={false} />
                    {/* Las keys de data siguen en EN (contrato inferCategory);
                        el eje traduce SOLO el display con CATEGORY_LABELS. */}
                    <XAxis
                      dataKey="name"
                      stroke="var(--muted-foreground)"
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v: string) => CATEGORY_LABELS[v] ?? v}
                    />
                    <YAxis
                      stroke="var(--muted-foreground)"
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                      width={32}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(245,179,1,0.08)" }}
                      labelFormatter={(v: string) => CATEGORY_LABELS[v] ?? v}
                      formatter={(value: any) => [value, "usos"]}
                      contentStyle={{
                        background: "var(--popover)",
                        border: "1px solid var(--line)",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="uses" fill="var(--gold)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* ---- Filtros de categoría ---- */}
            <div className="mb-6 flex flex-wrap gap-1.5 text-xs">
              <FilterChip
                label="Todas"
                active={filter === "all"}
                onClick={() => setFilter("all")}
              />
              {skillCategories.map((c) => (
                <FilterChip
                  key={c}
                  label={CATEGORY_LABELS[c] ?? c}
                  active={filter === c}
                  onClick={() => setFilter(c)}
                />
              ))}
            </div>

            {/* ---- Cards agrupadas por categoría ---- */}
            <div className="mb-12 space-y-10">
              {skillCategories.map((cat) => {
                const items = filtered
                  .filter((s) => s.category === cat)
                  .sort((a, b) => b.uses - a.uses);
                if (items.length === 0) return null;
                const Icon = categoryIcons[cat];
                // Guard del denominador: si toda la categoría tiene uses=0
                // (skills instaladas sin usar), Math.max(...0s)=0 →
                // intensity=0/0=NaN → "NaN%" visible. Con piso 1, una skill
                // idle da 0% honesto.
                const maxUses = Math.max(1, ...items.map((s) => s.uses));

                return (
                  <section key={cat}>
                    <div className="mb-4 flex items-center gap-3">
                      <div
                        className="flex h-7 w-7 items-center justify-center rounded-md border"
                        style={{ borderColor: "var(--line)", background: "var(--hud-panel)" }}
                      >
                        <Icon className="h-3.5 w-3.5 text-gold" />
                      </div>
                      <h2 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-foreground">
                        {CATEGORY_LABELS[cat] ?? cat}
                      </h2>
                      <div className="h-px flex-1" style={{ background: "var(--line)" }} />
                      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                        {items.length} skills · {items.reduce((a, s) => a + s.uses, 0)} usos
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {items.map((s) => {
                        const intensity = s.uses / maxUses;
                        const dotColor =
                          s.status === "active"
                            ? "var(--ok)"
                            : s.status === "stale"
                              ? "var(--hud-orange)"
                              : s.status === "broken"
                                ? "var(--destructive)"
                                : "rgba(138,133,118,0.5)";
                        return (
                          <div
                            key={s.name}
                            className="group relative overflow-hidden rounded-[10px] border p-4 transition-all hover:-translate-y-0.5 hover:border-gold hover:shadow-[0_6px_24px_rgba(245,179,1,0.14)]"
                            style={{
                              borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
                              background: "var(--hud-panel)",
                            }}
                          >
                            <div
                              aria-hidden
                              className="pointer-events-none absolute -top-10 -right-10 h-24 w-24 rounded-full opacity-20 blur-3xl transition-opacity group-hover:opacity-45"
                              style={{ background: "var(--gold)" }}
                            />
                            {/* Strip dorado al pie — acento visual */}
                            <span
                              aria-hidden
                              className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 opacity-50"
                              style={{ background: "var(--gold)" }}
                            />
                            {/* Hover sheen — barrido diagonal de luz */}
                            <div
                              aria-hidden
                              className="skill-card-sheen pointer-events-none absolute inset-y-0 -left-1/3 w-1/3"
                              style={{
                                background:
                                  "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.14) 50%, transparent 100%)",
                              }}
                            />

                            <div className="relative mb-3 flex items-start gap-3">
                              <div
                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border"
                                style={{
                                  borderColor: "var(--line)",
                                  background: "rgba(0,0,0,0.35)",
                                }}
                              >
                                <Icon className="h-4 w-4 text-gold" />
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="mb-0.5 flex items-center gap-2">
                                  <span
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{ background: dotColor }}
                                  />
                                  <HudTag>
                                    {STATUS_LABELS[s.status] ?? s.status} ·{" "}
                                    {SCOPE_LABELS[s.scope] ?? s.scope}
                                  </HudTag>
                                </div>
                                <div className="font-mono text-sm leading-tight font-semibold text-foreground">
                                  {s.name}
                                </div>
                                <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                                  Último uso {agoEs(s.lastUsed)}
                                </div>
                              </div>
                            </div>

                            <div className="relative mb-3 grid grid-cols-2 gap-2 text-[11px]">
                              <StatMini label="Usos" value={s.uses.toString()} />
                              <StatMini label="Carga" value={`${Math.round(intensity * 100)}%`} />
                            </div>

                            <div
                              className="relative mb-3 flex items-center gap-2 rounded-md border px-2.5 py-2"
                              style={{ borderColor: "var(--line)", background: "rgba(0,0,0,0.3)" }}
                            >
                              <Clock className="h-3 w-3 shrink-0 text-muted-foreground" />
                              <HudTag>Ahorra</HudTag>
                              <input
                                type="number"
                                min={0}
                                value={minutesFor(s.name)}
                                onChange={(e) => setMinutesFor(s.name, Number(e.target.value))}
                                className="w-12 bg-transparent text-right font-mono text-xs font-semibold tabular-nums outline-none"
                                aria-label={`${s.name} minutos ahorrados por uso`}
                              />
                              <span className="font-mono text-[10px] text-muted-foreground">
                                min/uso
                              </span>
                              <span className="ml-auto font-display text-[11px] font-bold tabular-nums text-gold">
                                {/* Ahorro por período: estrictamente uses7d (0 = 0m honesto) */}
                                {formatHours(minutesFor(s.name) * runsIn(s.uses7d, period))}
                                <span className="font-sans font-normal text-muted-foreground">
                                  {" "}
                                  / {PERIOD_ES[period]}
                                </span>
                              </span>
                            </div>

                            {/* Chips in:/out: — hoy siempre vacíos con live
                                data (inputs/outputs=[]); soporte latente. */}
                            <div className="relative flex flex-wrap items-center gap-1">
                              {s.inputs.map((i) => (
                                <span
                                  key={i}
                                  className="rounded-full border px-2 py-0.5 font-mono text-[9px] text-muted-foreground"
                                  style={{ borderColor: "var(--line)" }}
                                >
                                  in:{i}
                                </span>
                              ))}
                              {s.outputs.map((o) => (
                                <span
                                  key={o}
                                  className="rounded-full border px-2 py-0.5 font-mono text-[9px] text-muted-foreground"
                                  style={{ borderColor: "var(--line)" }}
                                >
                                  out:{o}
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </>
        )}

        {/* ---- Skills recomendadas (§26) — oculta si el recommender no
             emitió nada; independiente del gate hasAnySkills porque la
             data viene de otro campo (ld.skills.recommended). ---- */}
        {recommended.length > 0 && <SkillsRecomendadas recs={recommended} />}
      </div>
    </ContentPage>
  );
}
