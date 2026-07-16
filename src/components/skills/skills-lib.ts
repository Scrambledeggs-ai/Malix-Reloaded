/*
 * skills-lib — helpers compartidos de la capa /skills (v2 JARVIS).
 *
 * Todo lo que en v1 vivía como variables `let` a nivel de módulo mutadas en
 * render (ld, skills, hasAnySkills…) ahora son funciones puras que reciben
 * `ld` como argumento: el componente las llama con el valor de useLiveData()
 * y guarda el resultado en consts locales. Así los useMemo no mienten y el
 * concurrent rendering no rompe nada.
 */
import type { ComponentType, CSSProperties } from "react";
import { skillCategories } from "@/lib/mock-data";
import {
  Search,
  Code2,
  Eye,
  Brain,
  Video,
  Palette,
  Cog,
  BarChart3,
  Pencil,
  Network,
  ScrollText,
  MessageSquare,
  PlayCircle,
  HandCoins,
  Megaphone,
  TrendingUp,
  MousePointerClick,
  Sparkles,
} from "lucide-react";

export type SkillIcon = ComponentType<{ className?: string; style?: CSSProperties }>;

/* ---- Fila de skill para las secciones por categoría (contrato v1) ---- */
export interface SkillRow {
  name: string;
  category: (typeof skillCategories)[number];
  scope: "global" | "workspace";
  workspace: string | null;
  lastUsed: string;
  status: "active" | "stale" | "unused" | "broken";
  inputs: string[];
  outputs: string[];
  /** Total HISTÓRICO de invocaciones — SOLO display ("Usos: 35", "54 invocaciones"). */
  uses: number;
  /** Usos de los últimos 7 días — ÚNICA base válida para matemática de ROI/período. */
  uses7d: number;
}

/* Las KEYS de categoría siguen en INGLÉS (data consistency con
   inferCategory y skillCategories de mock-data); los labels de UI
   se traducen con CATEGORY_LABELS. No romper ese acoplamiento. */
export function inferCategory(name: string): (typeof skillCategories)[number] {
  const n = name.toLowerCase();
  if (n.includes("research") || n.includes("recall") || n.includes("brief")) return "Research";
  if (n.includes("review") || n.includes("audit")) return "Review";
  if (n.includes("memory") || n.includes("wrap") || n.includes("recall")) return "Memory";
  if (n.includes("video") || n.includes("script") || n.includes("intro") || n.includes("title"))
    return "Video";
  if (n.includes("page") || n.includes("design")) return "Design";
  if (n.includes("organize") || n.includes("indexer") || n.includes("automation"))
    return "Automation";
  if (n.includes("report") || n.includes("cost") || n.includes("snapshot")) return "Reporting";
  return "Coding";
}

/* El aggregator emite cada `/<comando>` que parseó del historial de Claude,
   con conteos de uso y timestamps. Mapeamos a la forma que esperan las cards.

   CONTRATO (no mezclar): `uses7d` es el ÚNICO contador válido para calcular
   ahorro por período (runsIn asume ventana de 7 días) — si es 0, el ROI es
   $0 honesto. `uses` (totalUses) es SOLO para display histórico; pasarlo por
   runsIn fabrica ahorro semanal desde usos de hace semanas. */
export function buildSkillsFromLive(ld: any): SkillRow[] {
  const live = ld?.skills?.active;
  if (!Array.isArray(live)) return [];
  return live.map((s: any): SkillRow => {
    const uses7d = Number(s?.uses7d) || 0;
    // El total histórico nunca puede ser menor que la ventana de 7d (guard
    // por si un aggregator viejo omite totalUses; no fabrica nada).
    const uses = Math.max(Number(s?.totalUses) || 0, uses7d);
    const status: SkillRow["status"] = uses7d > 0 ? "active" : uses > 0 ? "stale" : "unused";
    return {
      name: String(s?.name ?? "/skill"),
      category: inferCategory(String(s?.name ?? "")),
      scope: "global",
      workspace: null,
      lastUsed: String(s?.lastUsed ?? "—"),
      status,
      inputs: [],
      outputs: [],
      uses,
      uses7d,
    };
  });
}

/* ---- "Tus skills" (top cards, sección 20 del home v1) ---- */

export type TopSkillStatus = "active" | "dormant" | "dead";
export interface TopSkill {
  name: string;
  icon: SkillIcon;
  /** usos de los últimos 7 días (uses7d del aggregator, NO el total) */
  uses: number;
  /** SIEMPRE 0 por defecto — $0 hasta que el usuario calibre (honestidad) */
  minsPerRun: number;
  status: TopSkillStatus;
  lastUsed: string;
  estimateSource: "you" | "ai" | "manual";
}

/* Icono heurístico por keyword del nombre de la skill (fallback Sparkles). */
export function iconForSkill(name: string): SkillIcon {
  const n = name.toLowerCase();
  if (n.includes("title")) return Pencil;
  if (n.includes("research") || n.includes("recall")) return Search;
  if (n.includes("wrap") || n.includes("session") || n.includes("handoff")) return Network;
  if (n.includes("intro") || n.includes("script")) return ScrollText;
  if (n.includes("comment")) return MessageSquare;
  if (n.includes("video") || n.includes("play")) return PlayCircle;
  if (n.includes("invoice") || n.includes("money") || n.includes("bill")) return HandCoins;
  if (n.includes("ad") || n.includes("sponsor") || n.includes("market")) return Megaphone;
  if (n.includes("trend") || n.includes("signal") || n.includes("report")) return TrendingUp;
  if (n.includes("hook") || n.includes("scroll")) return MousePointerClick;
  return Sparkles;
}

/* Deriva las top cards desde liveData.skills.active. `uses` refleja los 7d
   móviles; status: con usos → active, >30d sin tocar → dead, resto dormant.
   minsPerRun queda en 0 hasta que el usuario calibre en el panel de ROI. */
export function deriveTopSkills(ld: any): TopSkill[] {
  const live = ld?.skills?.active;
  if (!Array.isArray(live) || live.length === 0) return [];
  const now = Date.now();
  return live.map((s: any): TopSkill => {
    const uses = Number(s?.uses7d) || 0;
    const lastUsedMs = Number(s?.lastUsedMs) || 0;
    const ageDays = lastUsedMs ? (now - lastUsedMs) / (1000 * 60 * 60 * 24) : 999;
    const status: TopSkillStatus = uses > 0 ? "active" : ageDays > 30 ? "dead" : "dormant";
    return {
      name: String(s?.name || "/skill"),
      icon: iconForSkill(String(s?.name || "")),
      uses,
      minsPerRun: 0,
      status,
      lastUsed: String(s?.lastUsed || "—"),
      estimateSource: "manual",
    };
  });
}

/* ---- Traducciones de display (las keys de data quedan en EN) ---- */

export const CATEGORY_LABELS: Record<string, string> = {
  Research: "Investigación",
  Coding: "Código",
  Review: "Revisión",
  Memory: "Memoria",
  Video: "Video",
  Design: "Diseño",
  Automation: "Automatización",
  Reporting: "Reportes",
};

export const STATUS_LABELS: Record<string, string> = {
  active: "activa",
  stale: "olvidada",
  unused: "sin uso",
  broken: "rota",
};

export const SCOPE_LABELS: Record<string, string> = {
  global: "global",
  workspace: "workspace",
};

export const categoryIcons: Record<string, SkillIcon> = {
  Research: Search,
  Coding: Code2,
  Review: Eye,
  Memory: Brain,
  Video: Video,
  Design: Palette,
  Automation: Cog,
  Reporting: BarChart3,
};

/* El aggregator emite timestamps en EN ("3h ago", "just now") — el JSON no
   se toca, la traducción es SIEMPRE en display: "hace 3h" / "ahora mismo". */
export function agoEs(s: string | undefined | null): string {
  if (!s) return "—";
  return s
    .replace(/^just now$/i, "ahora mismo")
    .replace(/ ago$/, "")
    .replace(/^(?!hace |ahora )/, "hace ");
}

export function periodWordEs(period: "day" | "week" | "month"): string {
  return period === "day" ? "hoy" : period === "week" ? "esta semana" : "este mes";
}
