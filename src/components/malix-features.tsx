import { useState, useEffect } from "react";
import { AlertTriangle, TrendingUp, Download, Target, Lightbulb, BarChart3 } from "lucide-react";

const BUDGET_KEY = "malix.budget-limit.v1";
const GOALS_KEY = "malix.productivity-goals.v1";

function readLS(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeLS(key: string, val: string) {
  try { localStorage.setItem(key, val); } catch {}
}

// ── Feature B: Budget Alert ────────────────────────────────────────────────

export function BudgetAlert({ liveData }: { liveData: any }) {
  const [limit, setLimit] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState("");

  useEffect(() => {
    const v = readLS(BUDGET_KEY);
    if (v) setLimit(Number(v));
  }, []);

  const daily = Array.isArray(liveData?.daily) ? liveData.daily : [];
  const now = new Date();
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const spentThisMonth = daily
    .filter((d: any) => String(d.day ?? "").startsWith(monthPrefix))
    .reduce((s: number, d: any) => s + (Number(d.cost) || 0), 0);

  if (!limit && !editing) {
    return (
      <button
        onClick={() => setEditing(true)}
        className="flex items-center gap-2 text-[11px] text-muted-foreground hover:text-foreground transition-colors px-3 py-2 rounded-md border border-dashed border-border hover:border-foreground/30"
      >
        <Target className="h-3.5 w-3.5" />
        Definir límite de presupuesto mensual
      </button>
    );
  }

  if (editing) {
    return (
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const v = parseFloat(input);
          if (!isNaN(v) && v > 0) {
            setLimit(v);
            writeLS(BUDGET_KEY, String(v));
          }
          setEditing(false);
        }}
      >
        <span className="text-[11px] text-muted-foreground">Límite mensual $</span>
        <input
          autoFocus
          type="number"
          min="1"
          step="0.01"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="w-24 rounded-md border border-border bg-background px-2 py-1 text-[12px] font-mono"
          placeholder="50.00"
        />
        <button type="submit" className="text-[11px] px-2 py-1 rounded-md" style={{ background: "var(--gold)", color: "var(--background)" }}>OK</button>
        <button type="button" onClick={() => setEditing(false)} className="text-[11px] text-muted-foreground hover:text-foreground">✕</button>
      </form>
    );
  }

  if (!limit) return null;
  const pct = Math.min(100, Math.round((spentThisMonth / limit) * 100));
  const over = spentThisMonth > limit;
  const warn = pct >= 80;

  return (
    <div
      className="flex items-center gap-3 px-3 py-2 rounded-md border text-[12px]"
      style={{
        borderColor: over ? "rgba(239,68,68,0.4)" : warn ? "rgba(251,191,36,0.4)" : "var(--border)",
        background: over ? "rgba(239,68,68,0.06)" : warn ? "rgba(251,191,36,0.06)" : "transparent",
      }}
    >
      <AlertTriangle
        className="h-3.5 w-3.5 shrink-0"
        style={{ color: over ? "#ef4444" : warn ? "#fbbf24" : "var(--muted-foreground)" }}
      />
      <span className="text-muted-foreground">
        {over ? "Presupuesto excedido" : `Presupuesto ${pct}% usado`}
      </span>
      <span className="font-mono font-semibold ml-auto" style={{ color: over ? "#ef4444" : warn ? "#fbbf24" : "var(--gold)" }}>
        ${spentThisMonth.toFixed(2)} / ${limit.toFixed(2)}
      </span>
      <button
        onClick={() => { setEditing(true); setInput(String(limit)); }}
        className="text-[10px] text-muted-foreground hover:text-foreground ml-1"
      >
        editar
      </button>
    </div>
  );
}

// ── Feature C: Cost Projection ─────────────────────────────────────────────

export function CostProjection({ liveData }: { liveData: any }) {
  const daily = Array.isArray(liveData?.daily) ? liveData.daily : [];
  if (daily.length < 3) return null;

  const now = new Date();
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const dayOfMonth = now.getDate();

  const thisMonthDays = daily.filter((d: any) => String(d.day ?? "").startsWith(monthPrefix));
  const spentThisMonth = thisMonthDays.reduce((s: number, d: any) => s + (Number(d.cost) || 0), 0);

  if (spentThisMonth === 0) return null;

  const dailyAvg = dayOfMonth > 0 ? spentThisMonth / dayOfMonth : 0;
  const projected = dailyAvg * daysInMonth;
  const remaining = daysInMonth - dayOfMonth;

  return (
    <div className="flex items-center gap-3 px-3 py-2 rounded-md border border-border text-[12px]">
      <TrendingUp className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      <span className="text-muted-foreground">Proyección del mes</span>
      <div className="flex items-center gap-3 ml-auto">
        <span className="text-muted-foreground font-mono">{remaining}d restantes</span>
        <span className="font-mono font-semibold" style={{ color: "var(--gold)" }}>
          ~${projected.toFixed(2)}
        </span>
      </div>
    </div>
  );
}

// ── Feature K: Export CSV ──────────────────────────────────────────────────

export function ExportButton({ liveData }: { liveData: any }) {
  function exportCSV() {
    const runs = Array.isArray(liveData?.runs) ? liveData.runs : [];
    if (runs.length === 0) return;

    const header = ["id", "workspace", "skill", "model", "started", "duration", "tokens", "cost_usd"].join(",");
    const rows = runs.map((r: any) =>
      [
        r.id ?? "",
        `"${(r.workspace ?? "").replace(/"/g, '""')}"`,
        `"${(r.skill ?? "").replace(/"/g, '""')}"`,
        r.model ?? "",
        r.started ?? "",
        r.duration ?? "",
        r.tokens ?? 0,
        r.cost ?? 0,
      ].join(",")
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `malix-actividad-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportProjectsCSV() {
    const projects = Array.isArray(liveData?.recentProjects) ? liveData.recentProjects : [];
    if (projects.length === 0) return;

    const header = ["proyecto", "sesiones", "mensajes", "costo_usd", "tokens", "ultima_actividad"].join(",");
    const rows = projects.map((p: any) =>
      [
        `"${(p.displayName ?? p.key ?? "").replace(/"/g, '""')}"`,
        p.sessions ?? 0,
        p.messages ?? 0,
        p.cost_usd ?? 0,
        p.tokens ?? 0,
        `"${p.lastActiveAgo ?? ""}"`,
      ].join(",")
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `malix-proyectos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={exportCSV}
        className="flex items-center gap-1.5 text-[11px] px-3 py-1.5 rounded-md border border-border text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
      >
        <Download className="h-3 w-3" />
        Exportar actividad CSV
      </button>
      <button
        onClick={exportProjectsCSV}
        className="flex items-center gap-1.5 text-[11px] px-3 py-1.5 rounded-md border border-border text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
      >
        <Download className="h-3 w-3" />
        Exportar proyectos CSV
      </button>
    </div>
  );
}

// ── Feature J: Productivity Goals ─────────────────────────────────────────

interface Goal {
  id: string;
  label: string;
  target: number;
  unit: string;
}

const DEFAULT_GOALS: Goal[] = [
  { id: "hours", label: "Tiempo ahorrado esta semana", target: 20, unit: "h" },
  { id: "projects", label: "Proyectos activos", target: 3, unit: "" },
];

export function ProductivityGoals({ liveData }: { liveData: any }) {
  const [goals] = useState<Goal[]>(() => {
    try {
      const v = readLS(GOALS_KEY);
      return v ? JSON.parse(v) : DEFAULT_GOALS;
    } catch {
      return DEFAULT_GOALS;
    }
  });

  const summary = liveData?.summary;
  const timeSaved7d = Number(liveData?.summary?.valueExtracted7d ?? 0);
  const projectCount = Number(summary?.projectsTracked ?? 0);

  const actuals: Record<string, number> = {
    hours: Math.round(timeSaved7d * 10) / 10,
    projects: projectCount,
  };

  if (goals.every((g) => actuals[g.id] === undefined)) return null;

  return (
    <div className="space-y-2">
      {goals.map((goal) => {
        const actual = actuals[goal.id] ?? 0;
        const pct = Math.min(100, goal.target > 0 ? Math.round((actual / goal.target) * 100) : 0);
        const done = actual >= goal.target;
        return (
          <div key={goal.id}>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <Target className="h-3 w-3" />
                {goal.label}
              </span>
              <span className="font-mono" style={{ color: done ? "var(--ok)" : "var(--gold)" }}>
                {actual}{goal.unit} / {goal.target}{goal.unit}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${pct}%`,
                  background: done ? "var(--ok)" : "var(--gold)",
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Feature H: Model Comparator ───────────────────────────────────────────

export function ModelComparator({ liveData }: { liveData: any }) {
  const models: any[] = Array.isArray(liveData?.modelUsage) ? liveData.modelUsage : [];
  if (models.length < 2) return null;

  const maxCost = Math.max(...models.map((m) => m.cost_usd ?? 0), 0.001);
  const maxMsgs = Math.max(...models.map((m) => m.messages ?? 0), 1);

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-5 py-3 border-b border-border">
        <BarChart3 className="h-4 w-4 text-muted-foreground" />
        <span className="text-[11px] uppercase tracking-wider text-muted-foreground">Comparador de modelos</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[12px]">
          <thead>
            <tr className="border-b border-border/60">
              <th className="px-5 py-2 text-left text-[10px] uppercase tracking-wider text-muted-foreground font-normal">Modelo</th>
              <th className="px-4 py-2 text-right text-[10px] uppercase tracking-wider text-muted-foreground font-normal">Mensajes</th>
              <th className="px-4 py-2 text-right text-[10px] uppercase tracking-wider text-muted-foreground font-normal">Tokens totales</th>
              <th className="px-4 py-2 text-right text-[10px] uppercase tracking-wider text-muted-foreground font-normal">Costo USD</th>
              <th className="px-4 py-2 text-right text-[10px] uppercase tracking-wider text-muted-foreground font-normal">$/msg</th>
              <th className="px-5 py-2 text-left text-[10px] uppercase tracking-wider text-muted-foreground font-normal w-32">Uso relativo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40">
            {models.map((m) => {
              const costPerMsg = m.messages > 0 ? m.cost_usd / m.messages : 0;
              const totalTokens = (m.input_tokens ?? 0) + (m.output_tokens ?? 0);
              const barPct = maxCost > 0 ? (m.cost_usd / maxCost) * 100 : 0;
              const msgPct = maxMsgs > 0 ? (m.messages / maxMsgs) * 100 : 0;
              const shortName = String(m.model ?? "").split("-").slice(-2).join("-") || m.model;
              return (
                <tr key={m.model} className="hover:bg-foreground/[0.02] transition-colors">
                  <td className="px-5 py-2.5 font-mono text-[11px] text-foreground/80">{shortName}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">{(m.messages ?? 0).toLocaleString()}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">{totalTokens.toLocaleString()}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold" style={{ color: "var(--gold)" }}>
                    ${(m.cost_usd ?? 0).toFixed(3)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground text-[10px]">
                    ${costPerMsg.toFixed(4)}
                  </td>
                  <td className="px-5 py-2.5">
                    <div className="space-y-1">
                      <div className="h-1.5 rounded-full bg-foreground/[0.06] overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${barPct}%`, background: "var(--gold)" }} />
                      </div>
                      <div className="h-1.5 rounded-full bg-foreground/[0.06] overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${msgPct}%`, background: "var(--ok)" }} />
                      </div>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="flex gap-4 px-5 py-2 border-t border-border/40 text-[9px] text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="inline-block w-2 h-1.5 rounded-full" style={{ background: "var(--gold)" }} /> Costo</span>
          <span className="flex items-center gap-1.5"><span className="inline-block w-2 h-1.5 rounded-full" style={{ background: "var(--ok)" }} /> Mensajes</span>
        </div>
      </div>
    </div>
  );
}

// ── Feature I: Skill Suggestions ──────────────────────────────────────────

export function SkillSuggestions({ liveData }: { liveData: any }) {
  const runs = Array.isArray(liveData?.runs) ? liveData.runs : [];
  const skills = liveData?.skills?.active ?? [];
  const installedNames = new Set(skills.map((s: any) => s.name?.toLowerCase()));

  const suggestions: { skill: string; reason: string }[] = [];

  const noSkillRuns = runs.filter((r: any) => !r.skill || r.skill === "—").length;
  const totalRuns = runs.length;

  if (totalRuns > 5 && noSkillRuns / totalRuns > 0.7) {
    if (!installedNames.has("/review") && !installedNames.has("review")) {
      suggestions.push({ skill: "/review", reason: "La mayoría de tus sesiones no usan skills — /review puede automatizar code review." });
    }
    if (!installedNames.has("/dream") && !installedNames.has("dream")) {
      suggestions.push({ skill: "/dream", reason: "Activá el análisis diario automático para no perder contexto entre sesiones." });
    }
  }

  const highCostRuns = runs.filter((r: any) => (r.cost ?? 0) > 0.5);
  if (highCostRuns.length > 2 && !installedNames.has("/simplify") && !installedNames.has("simplify")) {
    suggestions.push({ skill: "/simplify", reason: "Tus sesiones de alto costo sugieren prompts largos — /simplify puede reducirlos." });
  }

  if (suggestions.length === 0) return null;

  return (
    <div className="space-y-2">
      {suggestions.slice(0, 3).map((s, i) => (
        <div key={i} className="flex items-start gap-2 text-[11px]">
          <Lightbulb className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: "var(--gold)" }} />
          <div>
            <span className="font-mono font-semibold" style={{ color: "var(--gold)" }}>{s.skill}</span>
            <span className="text-muted-foreground ml-1.5">{s.reason}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
