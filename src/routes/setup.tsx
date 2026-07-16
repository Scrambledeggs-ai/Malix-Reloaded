/*
 * Setup wizard v2 — "Secuencia de arranque con checklist lateral" (JARVIS).
 *
 * Feedback ronda 1 (PLAN-FEEDBACK-1.md punto 7): rework visual total —
 * checklist vertical de fases estilo boot de nave a la izquierda (chips en
 * <md) + panel de contenido a la derecha; Welcome tipográfico a pantalla
 * completa; fase Valor con toggle POR HORA / SUELDO FIJO; fase Sueño con
 * popover "?", horarios 8AM/8PM/Personalizar y arte setup-dream-hud; fase
 * final con arte setup-imperio-online.
 *
 * Rediseño visual del onboarding sobre el design system de
 * src/components/jarvis/ (negro #050505 + dorado + crema + verde
 * solo-positivo, Orbitron/Rajdhani/JetBrains Mono, corner brackets,
 * paneles glass). La FUNCIONALIDAD es paridad 1:1 con el contrato
 * docs-dev/v2-jarvis/mapa-setup-wizard.md:
 *
 *  - Mismos pasos 0-7, mismos skippables {1,3,4,6} + {2 si demo}.
 *  - Mismas escrituras de localStorage (keys INTOCABLES) y los mismos
 *    StorageEvents sintéticos same-window (nombre/avatar en vivo).
 *  - Mismas detecciones (gate IS_DEMO_DATA, /__openclaw_status,
 *    /__hermes_status, reconciler que nunca pisa USER_TOUCHED_TOOLS).
 *  - El paso Activar sigue siendo pure-browser (el aggregate corre en
 *    terminal vía `bun run setup`; acá solo se persiste a localStorage).
 *  - El feed `finds` (dead code en v1) revive como "Registro de escaneo"
 *    en el paso Detectar — solo strings con data real.
 *
 * Dead code v1 eliminado: DetectScanLoader + SCAN_STAGES + stageIdx,
 * PasswordInput, fireConfetti local, ramas offline/error/aggregating
 * inalcanzables, fallback iconText/iconColor de ToolIcon y
 * ToolDef.lastActivity/defaultStatus (siempre muertos en la práctica).
 */
import dreamCosmos from "@/assets/dream-cosmos-imperio.webp";
// Arte del wizard: HUD del Sueño como fondo del
// header de la fase 6 + "imperio online" como hero de la fase final. Los
// assets viejos (imperio-hero-wide, setup-complete-imperio) ya no se importan.
import setupDreamHud from "@/assets/setup-dream-hud.png";
import setupImperioOnline from "@/assets/setup-imperio-online.png";

import imperioLogo from "@/assets/imperio-logo.webp";
import claudeLogo from "@/assets/claude-logo.webp";
import codexLogo from "@/assets/logos/codex.png";
import openaiLogo from "@/assets/logos/openai-gpt5.webp";
import vscodeLogo from "@/assets/logos/vscode.svg";
import openrouterLogo from "@/assets/logos/openrouter.webp";
import openclawLogo from "@/assets/logos/openclaw.svg";
import geminiLogo from "@/assets/logos/googlegemini.svg";
import pineconeLogo from "@/assets/logos/pinecone.webp";
import obsidianLogo from "@/assets/logos/obsidian.webp";
import notionLogo from "@/assets/logos/notion.png";
import antigravityLogo from "@/assets/logos/antigravity.webp";
import cursorLogo from "@/assets/logos/cursor.svg";
import zedLogo from "@/assets/logos/zed.svg";
import windsurfLogo from "@/assets/logos/windsurf.svg";
import jetbrainsLogo from "@/assets/logos/jetbrains.svg";
import aiderLogo from "@/assets/logos/aider.svg";
import codyLogo from "@/assets/logos/cody.svg";
import copilotLogo from "@/assets/logos/copilot.svg";
import gooseLogo from "@/assets/logos/goose.svg";
import continueLogo from "@/assets/logos/continue.svg";
import hermesAgentLogo from "@/assets/hermes-agent.webp";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Home } from "./index";
import { useLiveData } from "@/lib/use-live-data";
import { StageCorners } from "@/components/jarvis/hud";
import { J } from "@/components/jarvis/palette";
import {
  BootChecklist,
  BootChecklistChips,
  type BootPhase,
  CoreRingBackdrop,
  ScanLog,
  Eyebrow,
  H1,
  Sub,
  SectionLabel,
  JToggle,
  ToggleRow,
  RevealInput,
  CredentialConnectInput,
  GOLD_BTN_STYLE,
} from "@/components/setup/calibration-ui";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Brain,
  Check,
  Clock,
  Cog,
  Coins,
  Compass,
  Copy,
  ExternalLink,
  HelpCircle,
  KeyRound,
  Lightbulb,
  Loader2,
  MessagesSquare,
  Moon,
  Plus,
  Sparkles,
  Sun,
  Telescope,
  TrendingUp,
  Upload,
  User,
  Workflow,
  X,
  Zap,
} from "lucide-react";

// `/setup` NO es una página propia: renderiza el dashboard (Vista) con el
// modal del wizard forzado abierto. La URL /setup se mantiene para links
// directos y el --open=/setup de Vite, pero jamás se navega — el dashboard
// nunca se desmonta debajo del overlay (contrato con index.tsx).
function SetupRoute() {
  return <Home forceSetupModal />;
}

export const Route = createFileRoute("/setup")({
  head: () => ({
    meta: [
      { title: "Configura tu Motor Agéntico" },
      {
        name: "description",
        content:
          "Detecta tus herramientas, apunta a tus datos e instala Motor Agéntico en 90 segundos.",
      },
    ],
  }),
  component: SetupRoute,
});

// Texto oscuro sobre dorado (handoff .dbtn.go).
const INK = "#1a1304";

// ---------- Types ----------

type ToolKey =
  | "claude_code"
  | "claude_desktop"
  | "claude_vscode"
  | "antigravity"
  | "codex"
  | "hermes"
  | "gemini"
  | "anthropic_api"
  | "openai_api"
  | "openrouter"
  | "openclaw";

type ToolStatus = "detected" | "missing";

interface ToolDef {
  key: ToolKey;
  name: string;
  iconUrl: string;
  defaultPath?: string;
  envVar?: string;
  defaultOnIfDetected: boolean;
}

interface EnvKeyNeeded {
  name: string;
  reason: string;
  url?: string;
  optional: boolean;
}

interface AppDetectionEntry {
  detected: boolean;
  version?: string;
  path?: string;
  name?: string;
  configPath?: string;
  variants?: string[];
}

interface TerminalDetections {
  current: { detected: boolean; name?: string };
  installed: {
    warp: AppDetectionEntry;
    ghostty: AppDetectionEntry;
    iterm: AppDetectionEntry;
    hyper: AppDetectionEntry;
    alacritty: AppDetectionEntry;
    wezterm: AppDetectionEntry;
    tabby: AppDetectionEntry;
    appleTerminal: AppDetectionEntry;
  };
}

interface DetectionShape {
  apps: {
    antigravity: AppDetectionEntry;
    claudeApp: AppDetectionEntry;
    claudeCode: AppDetectionEntry;
    cursor: AppDetectionEntry;
    codex: AppDetectionEntry;
    // Hermes Agent de Nous Research (venv Python en ~/.hermes/hermes-agent/)
    hermes: AppDetectionEntry;
    // IDEs / editores
    vscode: AppDetectionEntry;
    vscodeInsiders: AppDetectionEntry;
    zed: AppDetectionEntry;
    windsurf: AppDetectionEntry;
    jetbrains: AppDetectionEntry;
    // CLIs de IA
    aider: AppDetectionEntry;
    continueCli: AppDetectionEntry;
    copilotCli: AppDetectionEntry;
    cody: AppDetectionEntry;
    goose: AppDetectionEntry;
    geminiCli: AppDetectionEntry;
    // Terminales (shell actual + lista de instaladas)
    terminals: TerminalDetections;
  };
  memoryStores: {
    pinecone: { detected: boolean; hasKey: boolean; indexes?: number; totalVectors?: number };
    obsidian: {
      detected: boolean;
      vaultPath?: string;
      files?: number;
      vaults?: { path: string; files: number }[];
    };
    notion: { detected: boolean; appPath?: string; hasToken: boolean };
    logseq: { detected: boolean; appPath?: string; configPath?: string };
  };
  envKeysNeeded: EnvKeyNeeded[];
  envKeysPresent: string[];
}

export interface ConfigShape {
  version: string;
  createdAt?: string;
  tools: Partial<Record<ToolKey, { enabled: boolean; path?: string; envVar?: string }>>;
  memory?: { sources: string[]; primaryPath?: string };
  valuation?: { hourlyRateUsd: number };
  envKeys?: Record<string, string>;
  dream?: {
    enabled: boolean;
    schedule: { frequency: "daily" | "weekly"; time: string; tz: string };
    webSearch: boolean;
    heroImage: boolean;
    imageApiKey?: string;
  };
  privacy?: { acknowledgedAt: string; outboundCalls: string[] };
}

// ---------- Señales de detección a nivel módulo ----------
//
// Sentinel de demo-data — lo escribe aggregate.ts en live-data.example.json.
// true = el paso Detectar suprime pills "detectado" falsas para que un clone
// fresco JAMÁS vea falsos positivos de herramientas que no tiene.
let IS_DEMO_DATA = true;

// Señales reales de Anthropic + OpenRouter derivadas de live-data.json —
// dejamos de fingir "detectado" independiente de la realidad.
let ANTHROPIC_DETECTED = false;
let OPENROUTER_DETECTED = false;
let CLAUDE_MEMORY_PRESENT = false;
let CHATGPT_MEMORY_PRESENT = false;
let DETECTION: DetectionShape | null = null;

// Hidratado desde useLiveData() dentro de SetupModal (en el cuerpo del
// render, ANTES de que los steps lean estas globals — orden sensible).
function hydrateLiveSignals(liveData: any) {
  IS_DEMO_DATA = liveData?.isExample === true;
  const sub = liveData?.subscriptions?.claude;
  ANTHROPIC_DETECTED = !!sub && (sub.credCount ?? 0) > 0;
  const present: string[] = liveData?.detection?.envKeysPresent ?? [];
  const orSub = liveData?.subscriptions?.openrouter;
  OPENROUTER_DETECTED = present.includes("OPENROUTER_API_KEY") || !!orSub?.label;
  // Señales de fuentes de memoria — solo true cuando el aggregator vio
  // historial de verdad. En un clone nuevo (o con el example file) ambas
  // quedan false y no auto-tickeamos fuentes que el usuario no tiene.
  if (IS_DEMO_DATA) {
    CLAUDE_MEMORY_PRESENT = false;
    CHATGPT_MEMORY_PRESENT = false;
  } else {
    const projects = Number(liveData?.summary?.projectsTracked ?? 0);
    CLAUDE_MEMORY_PRESENT = projects > 0;
    CHATGPT_MEMORY_PRESENT = liveData?.subscriptions?.chatgpt?.present === true;
  }
  DETECTION = liveData?.detection ?? null;
}

// Las 11 herramientas monitoreables. La señal real del badge/toggle viene de
// detectionForTool() + resolveStatus() en render-time; acá solo viven los
// defaults de path/envVar y la política defaultOnIfDetected.
// OJO paridad v1: openrouter con defaultOnIfDetected=false — en v1 se
// computaba en el import (antes de hidratar) y siempre era false.
const TOOLS: ToolDef[] = [
  {
    key: "claude_code",
    name: "Claude Code",
    iconUrl: claudeLogo,
    defaultPath: "~/.claude",
    defaultOnIfDetected: true,
  },
  {
    key: "claude_desktop",
    name: "Claude Desktop",
    iconUrl: claudeLogo,
    defaultPath: "~/.claude",
    defaultOnIfDetected: true,
  },
  {
    key: "claude_vscode",
    name: "Claude in VS Code",
    iconUrl: vscodeLogo,
    defaultPath: "~/.claude",
    defaultOnIfDetected: false,
  },
  {
    key: "antigravity",
    name: "AntiGravity",
    iconUrl: antigravityLogo,
    defaultPath: "~/.antigravity",
    defaultOnIfDetected: true,
  },
  {
    key: "codex",
    name: "OpenAI Codex",
    iconUrl: codexLogo,
    defaultPath: "~/.codex",
    defaultOnIfDetected: true,
  },
  {
    key: "hermes",
    name: "Hermes Agent",
    iconUrl: hermesAgentLogo,
    defaultPath: "~/.hermes/hermes-agent",
    defaultOnIfDetected: true,
  },
  {
    key: "gemini",
    name: "Gemini CLI",
    iconUrl: geminiLogo,
    defaultPath: "~/.config/gemini-cli",
    defaultOnIfDetected: false,
  },
  {
    key: "anthropic_api",
    name: "Anthropic API",
    iconUrl: claudeLogo,
    envVar: "ANTHROPIC_API_KEY",
    defaultOnIfDetected: false,
  },
  {
    key: "openai_api",
    name: "OpenAI API",
    iconUrl: openaiLogo,
    envVar: "OPENAI_API_KEY",
    defaultOnIfDetected: false,
  },
  {
    key: "openrouter",
    name: "OpenRouter",
    iconUrl: openrouterLogo,
    envVar: "OPENROUTER_API_KEY",
    defaultOnIfDetected: false,
  },
  {
    key: "openclaw",
    name: "OpenClaw",
    iconUrl: openclawLogo,
    defaultPath: "~/.openclaw",
    defaultOnIfDetected: true,
  },
];

// Mapea ToolKey interno al contrato de detección de aggregate.ts. Sin entry
// = la capa de detección aún no conoce esa tool (caen al fallback). Se
// excluye `terminals` porque es un agregado anidado, no un AppDetectionEntry.
type DetectionAppKey = Exclude<keyof DetectionShape["apps"], "terminals">;
const TOOL_DETECTION_KEY: Partial<Record<ToolKey, DetectionAppKey>> = {
  claude_code: "claudeCode",
  claude_desktop: "claudeApp",
  // claude_vscode → sin contrato de detección, queda default
  antigravity: "antigravity",
  codex: "codex",
  hermes: "hermes",
  // gemini, anthropic_api, openai_api, openrouter, openclaw → fallback
};

// Toggles que el usuario tocó a mano ESTA sesión. Las señales de detección
// llegan async (live-data hidrata tarde) y el reconciler que auto-enciende
// detecciones tardías NUNCA debe pelear con una decisión explícita del
// usuario. A nivel módulo para sobrevivir los remounts al navegar steps.
const USER_TOUCHED_TOOLS = new Set<ToolKey>();

function detectionForTool(
  tool: ToolDef,
): { detected: boolean; label: string; meta?: string } | null {
  if (!DETECTION?.apps) return null;
  const k = TOOL_DETECTION_KEY[tool.key];
  if (!k) return null;
  const entry = DETECTION.apps[k] as AppDetectionEntry | undefined;
  if (!entry) return null;
  if (!entry.detected) {
    return { detected: false, label: "No encontrado" };
  }
  // Solo anteponemos "v" a versiones numéricas peladas ("0.14.0") — algunos
  // detectores reportan un string descriptivo que ya trae nombre + versión
  // ("Hermes Agent v0.14.0 (2026.5.16)") y el doble prefijo se ve roto.
  const raw = entry.version?.trim();
  const ver = raw ? (/^\d/.test(raw) ? `v${raw}` : raw) : null;
  return {
    detected: true,
    label: ver ? `Detectado · ${ver}` : "Detectado",
    meta: entry.path,
  };
}

function normalizeJsonValue(value: unknown, seen = new WeakSet<object>()): unknown {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "function") {
    throw new TypeError("La configuración contiene una función y no se puede guardar como JSON.");
  }
  if (value === undefined || value === null || typeof value !== "object") return value;
  if (seen.has(value)) {
    throw new TypeError(
      "La configuración contiene una referencia circular y no se puede guardar como JSON.",
    );
  }
  seen.add(value);
  if (Array.isArray(value)) {
    const arr = value.map((item) => normalizeJsonValue(item, seen));
    seen.delete(value);
    return arr;
  }
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    const normalized = normalizeJsonValue(entry, seen);
    if (normalized !== undefined) out[key] = normalized;
  }
  seen.delete(value);
  return out;
}

function serializeConfig(final: ConfigShape): { config: ConfigShape; json: string } {
  const config = normalizeJsonValue(final) as ConfigShape;
  const json = JSON.stringify(config);
  if (!json) throw new TypeError("La configuración no se pudo serializar.");
  return { config, json };
}

// Fuente ÚNICA de verdad para "¿está detectada de verdad?" — la usan tanto
// el badge como el estado inicial del toggle. Fix histórico del bug de
// OpenRouter donde el badge decía "No encontrado" pero el toggle quedaba
// encendido en silencio.
function isToolReallyDetected(tool: ToolDef): boolean {
  // Preferimos entries reales del contrato de detección cuando existen.
  const real = detectionForTool(tool);
  if (real) return real.detected;
  // Tools sin contrato: señales por-tool derivadas de live-data.
  if (tool.key === "anthropic_api") return ANTHROPIC_DETECTED;
  if (tool.key === "openrouter") return OPENROUTER_DETECTED;
  // Sin contrato ni señal derivada no afirmamos detección — y demo data
  // miente, así que un clone fresco nunca ve toggles pre-encendidos. (El v1
  // caía a un defaultStatus que en la práctica siempre era "missing".)
  return false;
}

// Tools cuyo `enabled` vino de una config guardada (instalada o borrador).
// El reconciler de detección tardía y el auto-tick de OpenClaw no deben pisar
// esas decisiones: re-correr el wizard sin tocar nada jamás revierte lo que
// el usuario ya decidió en una pasada anterior.
const STORED_TOOL_DECISIONS = new Set<ToolKey>();

// Lee y parsea una config guardada en localStorage. null si no existe, no
// parsea, o no tiene forma de objeto — jamás lanza (SSR-safe: en server
// devuelve null y la base queda intacta, igual que el primer render cliente
// en frío).
function readStoredConfig(key: string): Partial<ConfigShape> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Partial<ConfigShape>;
  } catch {
    return null;
  }
}

// Mergea una config guardada SOBRE la base de detección, sección por sección
// y validando forma (el resultado sigue siendo un ConfigShape serializable —
// serializeConfig no cambia). Registra cada tool con decisión guardada en
// STORED_TOOL_DECISIONS. No copia version/createdAt: eso lo fija Activar.
function mergeStoredConfig(base: ConfigShape, stored: Partial<ConfigShape> | null): ConfigShape {
  if (!stored) return base;
  const next: ConfigShape = { ...base };
  if (stored.tools && typeof stored.tools === "object") {
    const tools = { ...base.tools };
    for (const t of TOOLS) {
      const entry = stored.tools[t.key];
      if (entry && typeof entry.enabled === "boolean") {
        tools[t.key] = { ...tools[t.key], ...entry };
        STORED_TOOL_DECISIONS.add(t.key);
      }
    }
    next.tools = tools;
  }
  if (stored.memory && Array.isArray(stored.memory.sources)) next.memory = stored.memory;
  const rate = stored.valuation?.hourlyRateUsd;
  if (typeof rate === "number" && Number.isFinite(rate) && rate > 0) {
    next.valuation = { hourlyRateUsd: rate };
  }
  if (stored.envKeys && typeof stored.envKeys === "object") {
    next.envKeys = { ...base.envKeys, ...stored.envKeys };
  }
  if (stored.dream && typeof stored.dream === "object" && stored.dream.schedule) {
    next.dream = stored.dream;
  }
  if (stored.privacy) next.privacy = stored.privacy;
  return next;
}

function buildInitialConfig(): ConfigShape {
  const tools: ConfigShape["tools"] = {};
  for (const t of TOOLS) {
    // El toggle arranca encendido SOLO si detectamos la tool de verdad Y su
    // política dice pre-encender al detectar. Todo lo demás (missing,
    // demo-data, señal ambigua) arranca apagado.
    const detected = isToolReallyDetected(t);
    const enabled = detected && t.defaultOnIfDetected;
    tools[t.key] = t.envVar ? { enabled, envVar: t.envVar } : { enabled, path: t.defaultPath };
  }
  // Sembramos envKeys con strings vacíos para las keys que la capa de
  // detección marcó como necesarias — mantiene la forma del JSON estable.
  // Toleramos envKeysNeeded ausente/no-array para no crashear cuando el
  // wizard renderiza antes de que live-data hidrate.
  const envKeys: Record<string, string> = {};
  const needed = Array.isArray(DETECTION?.envKeysNeeded) ? DETECTION!.envKeysNeeded : [];
  for (const k of needed) envKeys[k.name] = "";
  // Auto-tick de fuentes de memoria SOLO cuando el aggregator las detectó.
  // Hardcodear ["claude_memory","chatgpt_memory"] mostraba dos fuentes
  // pre-marcadas en installs frescos que no tenían ninguna.
  const memorySources: string[] = [];
  if (CLAUDE_MEMORY_PRESENT) memorySources.push("claude_memory");
  if (CHATGPT_MEMORY_PRESENT) memorySources.push("chatgpt_memory");

  const base: ConfigShape = {
    version: "1.0.0",
    tools,
    memory: { sources: memorySources },
    envKeys,
  };
  // Precedencia al abrir el wizard: base de detección → config instalada →
  // borrador (el borrador gana). Así "Volver a correr el wizard" precarga lo
  // ya decidido, y el confirm de Cancelar ("Tu progreso se guardará como
  // borrador") cumple su promesa. /setup NUNCA borra motor-agentico-config
  // por solo visitarse; el borrador se borra únicamente al Activar
  // (persistInstalledConfig).
  STORED_TOOL_DECISIONS.clear();
  const installed = readStoredConfig("motor-agentico-config");
  const draft = readStoredConfig("motor-agentico-config-draft");
  return mergeStoredConfig(mergeStoredConfig(base, installed), draft);
}

// LA escritura final. Devuelve la config escrita, o null si localStorage
// falló (modo privado / storage lleno) — StepYoureSet muestra la error card
// con ese null.
function persistInstalledConfig(final: ConfigShape, markJustInstalled = false): ConfigShape | null {
  if (typeof window === "undefined") return final;
  try {
    const { config, json } = serializeConfig(final);
    window.localStorage.setItem("motor-agentico-config", json);
    // El resto de la app ($/h en Skills, ROI) lee la tarifa de SU propia key
    // vía useTimeSaved (src/lib/time-saved.ts), no del blob de config —
    // espejamos la elección del wizard ahí o el paso 5 no tiene efecto.
    const rate = config.valuation?.hourlyRateUsd;
    if (typeof rate === "number" && Number.isFinite(rate) && rate > 0) {
      window.localStorage.setItem("motor-agentico.hourly-rate.v1", String(Math.round(rate)));
    }
    window.localStorage.removeItem("motor-agentico-config-draft");
    if (markJustInstalled) {
      window.localStorage.setItem("motor-agentico-just-installed", "1");
    }
    return config;
  } catch (err) {
    console.error("[setup] failed to persist installed config:", err);
    return null;
  }
}

// Fases numeradas visibles. Welcome es un pre-roll (índice interno 0) y no
// está en esta lista — el checklist de arranque se oculta durante Welcome y muestra
// 1..7 cuando el wizard arranca. "Listo" es la fase final y la de cierre.
const STEP_TITLES = [
  "Hazlo tuyo",
  "Detectar herramientas",
  "Memoria",
  "API keys",
  "Valor de tu tiempo",
  "Cadencia del Sueño",
  "Listo",
];

// Índices internos: 0 = Welcome (pre-roll), 1..7 = fases visibles en orden.
const LAST_STEP_INDEX = STEP_TITLES.length; // 7 ("Listo", también cierre)
const FINISH_STEP_INDEX = LAST_STEP_INDEX;

// Checklist lateral "secuencia de arranque" — una entrada por fase 1..7 en
// el MISMO orden que STEP_TITLES (que sigue siendo la fuente de los títulos
// humanos dentro de cada fase). Labels mono cortos estilo boot de nave.
const PHASES: BootPhase[] = [
  { code: "01", label: "IDENTIDAD", sub: "Nombre y foto" },
  { code: "02", label: "SENSORES", sub: "Detección de herramientas" },
  { code: "03", label: "MEMORIA", sub: "Tus stores de notas" },
  { code: "04", label: "CLAVES", sub: "API keys de tus cuentas" },
  { code: "05", label: "VALOR", sub: "Cuánto vale tu hora" },
  { code: "06", label: "SUEÑO", sub: "Cadencia nocturna" },
  { code: "07", label: "ARRANQUE", sub: "Activa tu Motor" },
];

const AVATAR_STORAGE_KEY = "motor-agentico.avatar.v1";
const OPERATOR_NAME_KEY = "motor-agentico.operator-name.v1";

// ---------- SetupModal — shell del wizard ----------
//
// El wizard renderizado como modal centrado SOBRE el dashboard. El dashboard
// siempre renderiza debajo; este componente solo posee el estado interno del
// wizard (fase, config, navegación). Al terminar (o cancelar) dispara
// `onClose` y el padre nos desmonta.
//
// Sin useNavigate — el punto entero de la arquitectura modal es que nunca
// navegamos. Solo cambios de estado.
export function SetupModal({ onClose }: { onClose: () => void }) {
  // Hidrata las señales de detección a nivel módulo desde runtime data.
  const liveData = useLiveData();
  hydrateLiveSignals(liveData);
  const [step, setStep] = useState(0);
  const [config, setConfig] = useState<ConfigShape>(() => buildInitialConfig());

  const updateConfig = useCallback(
    (patch: (prev: ConfigShape) => { next: ConfigShape; flashed: string[] }) => {
      setConfig((prev) => {
        const { next } = patch(prev);
        // `flashed` queda sin uso a propósito — el drawer derecho se removió,
        // no hay nada que flashear. Mantenemos el contrato del patch para que
        // los steps sigan genéricos.
        return next;
      });
    },
    [],
  );

  const next = useCallback(() => setStep((s) => Math.min(s + 1, LAST_STEP_INDEX)), []);
  const back = useCallback(() => setStep((s) => Math.max(s - 1, 0)), []);

  // Fase más lejana ya visitada esta sesión — el checklist lateral permite
  // saltar hacia CUALQUIER fase ya visitada (nunca hacia adelante a ciegas).
  // El salto es el mismo setStep de next/back: cero navegación, cero pérdida
  // de estado (config vive en este componente; USER_TOUCHED_TOOLS es
  // module-level y sobrevive los remounts de steps).
  const [maxVisited, setMaxVisited] = useState(0);
  useEffect(() => {
    setMaxVisited((m) => (step > m ? step : m));
  }, [step]);
  const goTo = useCallback(
    (target: number) => {
      if (target < 1 || target > maxVisited || target > LAST_STEP_INDEX) return;
      setStep(target);
    },
    [maxVisited],
  );

  const requestClose = useCallback(() => {
    if (confirm("¿Cancelar configuración? Tu progreso se guardará como borrador.")) {
      try {
        localStorage.setItem("motor-agentico-config-draft", JSON.stringify(config));
      } catch {}
      onClose();
    }
  }, [config, onClose]);

  // Atajos de teclado: Enter avanza (salvo foco en input/textarea o fase
  // final); Escape pide confirmación y guarda borrador.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && step < FINISH_STEP_INDEX) {
        const tag = (document.activeElement?.tagName ?? "").toLowerCase();
        if (tag === "input" || tag === "textarea") return;
        next();
      }
      if (e.key === "Escape") {
        requestClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, next, requestClose]);

  // Persistir borrador en cada cambio de config.
  useEffect(() => {
    try {
      localStorage.setItem("motor-agentico-config-draft", JSON.stringify(config));
    } catch {}
  }, [config]);

  // Saltables: Hazlo tuyo (1), Memoria (3), API keys (4), Cadencia (6).
  // En demo, Detectar (2) también se puede saltar porque el empty-state ya
  // manda al usuario a correr el aggregator y volver.
  const skippableSteps = new Set<number>([1, 3, 4, 6]);
  if (IS_DEMO_DATA) skippableSteps.add(2);

  return (
    <div
      // Capa modal: overlay fixed full-viewport sobre el dashboard. El
      // dashboard renderiza debajo; esta capa lo oscurece + blurea sin
      // reemplazarlo. z-50 nos deja arriba del shell.
      className="fixed inset-0 z-50 overflow-y-auto text-foreground"
      style={{
        background:
          "radial-gradient(1000px 640px at 50% 36%, rgba(26,20,8,0.90) 0%, rgba(7,7,6,0.94) 55%, rgba(5,5,5,0.97) 100%)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Configura Motor Agéntico"
    >
      {/* Textura HUD: grilla dorada + scanlines (decorativas, del handoff) */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0 opacity-25"
        style={{
          backgroundImage:
            "linear-gradient(var(--line) 1px, transparent 1px), linear-gradient(90deg, var(--line) 1px, transparent 1px)",
          backgroundSize: "46px 46px",
          maskImage: "radial-gradient(900px 620px at 50% 45%, #000 30%, transparent 80%)",
          WebkitMaskImage: "radial-gradient(900px 620px at 50% 45%, #000 30%, transparent 80%)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0 opacity-[0.05]"
        style={{
          background: "repeating-linear-gradient(0deg, #fff 0 1px, transparent 1px 3px)",
          mixBlendMode: "overlay",
        }}
      />
      {/* Anillos del reactor como marca de agua — motivo "calibración".
          En el Welcome (pantalla completa tipográfica) suben de intensidad
          para hacer de fondo protagonista. */}
      <CoreRingBackdrop strong={step === 0} />

      {/* Esquina sup-izq: marca + subtítulo de la secuencia */}
      <div className="fixed top-5 left-6 z-[60] inline-flex items-center gap-3">
        <img
          src={imperioLogo}
          alt="Motor Agéntico"
          className="h-8 w-8 shrink-0 object-contain"
          style={{ filter: "drop-shadow(0 0 10px rgba(245,179,1,0.35))" }}
        />
        <div className="hidden flex-col sm:flex">
          <span className="font-display text-[12px] font-black tracking-[3px] text-foreground">
            MOTOR <span className="text-gold">AGÉNTICO</span>
          </span>
          <span className="font-mono text-[8.5px] uppercase tracking-[0.28em] text-muted-foreground">
            Calibración del núcleo
          </span>
        </div>
      </div>
      <button
        onClick={requestClose}
        className="fixed top-5 right-6 z-[60] inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
        aria-label="Cerrar configuración"
      >
        <X className="h-3.5 w-3.5" /> Cerrar
      </button>

      {/* Viewport. Welcome = pantalla completa tipográfica centrada sobre
          los anillos del reactor. Fases 1..7 = layout de dos columnas:
          checklist de arranque a la izquierda (chips horizontales en <md) +
          panel de contenido con corner brackets a la derecha. */}
      <div className="relative z-[5] mx-auto flex min-h-full w-full max-w-[1180px] flex-col px-4 py-16 md:px-8 md:py-20">
        {step === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
            <div className="animate-in fade-in slide-in-from-bottom-3 duration-500">
              <StepWelcome />
            </div>
            <button
              onClick={next}
              className="group animate-in fade-in mt-11 inline-flex items-center gap-2 rounded-[9px] px-7 py-3 text-base font-bold transition-transform duration-700 hover:scale-[1.02] active:scale-[0.99]"
              style={GOLD_BTN_STYLE}
            >
              Empezar
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-5 md:flex-row md:items-start md:gap-10">
            {/* Checklist colapsado a chips horizontales en pantallas chicas */}
            <div className="md:hidden">
              <BootChecklistChips
                phases={PHASES}
                current={step}
                maxVisited={maxVisited}
                onSelect={goTo}
              />
            </div>

            {/* Columna izquierda fija — checklist vertical estilo boot */}
            <aside className="hidden w-[230px] shrink-0 md:block">
              <div className="sticky top-24">
                <BootChecklist
                  phases={PHASES}
                  current={step}
                  maxVisited={maxVisited}
                  onSelect={goTo}
                />
              </div>
            </aside>

            {/* Panel de contenido. Glass HUD con corner brackets — la
                "ventana" de la secuencia de calibración. */}
            <main className="min-w-0 flex-1">
              <div
                className="relative w-full overflow-hidden rounded-[14px] border backdrop-blur-[6px]"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(22,17,4,0.60) 0%, rgba(10,8,2,0.72) 100%)",
                  borderColor: "color-mix(in oklab, var(--gold) 22%, transparent)",
                  boxShadow:
                    "0 24px 64px -16px rgba(0,0,0,0.6), inset 0 1px 0 rgba(245,179,1,0.10)",
                }}
              >
                <StageCorners className="m-1.5" />
                <div className="px-6 py-11 md:px-14 md:py-14">
                  <StepContent
                    step={step}
                    config={config}
                    updateConfig={updateConfig}
                    onFinish={(finalFromActivate?: ConfigShape) => {
                      const final = finalFromActivate ?? {
                        ...config,
                        createdAt: new Date().toISOString(),
                      };
                      // Persistimos y marcamos just-installed; el onClose del
                      // padre lee + borra ese marker (contrato con index.tsx).
                      persistInstalledConfig(final, true);
                      onClose();
                    }}
                  />
                </div>
              </div>

              {/* Nav inferior — comparte ancho con el panel */}
              <div className="mt-6 flex w-full items-center justify-between">
                <button
                  onClick={back}
                  disabled={step === 0}
                  className="group inline-flex items-center gap-1.5 rounded-md px-3 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-25"
                >
                  <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />{" "}
                  Atrás
                </button>

                <div className="flex items-center gap-2">
                  {skippableSteps.has(step) && (
                    <button
                      onClick={next}
                      className="rounded-md px-3 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
                    >
                      Saltar
                    </button>
                  )}
                  {step < FINISH_STEP_INDEX && (
                    <button
                      onClick={next}
                      className="group inline-flex items-center gap-2 rounded-[9px] px-5 py-2.5 text-sm font-bold transition-transform hover:scale-[1.02] active:scale-[0.99]"
                      style={GOLD_BTN_STYLE}
                    >
                      Siguiente
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  )}
                </div>
              </div>
            </main>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- Router de contenido por fase ----------

function StepContent({
  step,
  config,
  updateConfig,
  onFinish,
}: {
  step: number;
  config: ConfigShape;
  updateConfig: (patch: (prev: ConfigShape) => { next: ConfigShape; flashed: string[] }) => void;
  onFinish: (finalConfig?: ConfigShape) => void;
}) {
  // El Welcome (step 0) no pasa por acá — es pantalla completa centrada y lo
  // renderiza SetupModal directamente; este router cubre las fases 1..7.
  return (
    <div key={step} className="animate-in fade-in slide-in-from-right-4 duration-300">
      {step === 1 && <StepPersonalize />}
      {step === 2 && <StepDetect config={config} updateConfig={updateConfig} />}
      {step === 3 && <StepMemoryConnect config={config} updateConfig={updateConfig} />}
      {step === 4 && <StepApiKeys config={config} updateConfig={updateConfig} />}
      {step === 5 && <StepValue config={config} updateConfig={updateConfig} />}
      {step === 6 && <StepDream config={config} updateConfig={updateConfig} />}
      {step === 7 && <StepYoureSet config={config} onFinish={onFinish} />}
    </div>
  );
}

// ---------- Fase 0: Welcome (pre-roll) ----------

function StepWelcome() {
  // Limpia estado de instalación/scan al montar para que re-correr el wizard
  // arranque limpio. NO borramos "motor-agentico-config" acá — esa es la
  // config instalada de la que depende el dashboard; se sobreescribe al
  // Activar, nunca se borra por solo visitar /setup. Tampoco borramos
  // "motor-agentico-config-draft": es el borrador que promete el confirm de
  // Cancelar — buildInitialConfig lo restaura y solo Activar lo borra.
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem("motor-agentico-just-installed");
      // Limpia los guards legacy del scan viejo
      window.sessionStorage.removeItem("motor-agentico.scan-completed");
      window.sessionStorage.removeItem("motor-agentico.scan-reloaded");
    } catch {}
  }, []);

  // Pantalla completa tipográfica: sin hero de imagen — los anillos del
  // reactor (CoreRingBackdrop en modo strong) hacen de fondo sutil y los 3
  // badges Detectar/Configurar/Activar se leen como mini-línea de proceso.
  return (
    <div className="relative mx-auto max-w-2xl">
      <div className="flex justify-center">
        <Eyebrow>Bienvenido</Eyebrow>
      </div>
      <h1 className="font-display mx-auto mb-6 text-[34px] leading-[1.08] font-black tracking-tight text-foreground md:text-[52px]">
        Configura tu
        <br />
        <span className="text-gold" style={{ textShadow: "0 0 44px rgba(245,179,1,0.35)" }}>
          Motor Agéntico.
        </span>
      </h1>
      <p
        className="mx-auto mb-10 max-w-[52ch] text-[15px] leading-relaxed md:text-base"
        style={{ color: "color-mix(in oklab, var(--foreground) 76%, transparent)" }}
      >
        Detectamos tus herramientas, apuntamos a tus datos e instalamos tu Revisión del Sueño
        diaria. 90 segundos — sin compromisos.
      </p>

      {/* Mini-línea de proceso: Detectar → Configurar → Activar */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <WelcomeChip icon={<Cog className="h-3.5 w-3.5" />} label="Detectar" color={J.gold} />
        <span
          aria-hidden
          className="h-px w-6 shrink-0 md:w-10"
          style={{ background: `linear-gradient(90deg, ${J.gold}88, ${J.cream}66)` }}
        />
        <WelcomeChip
          icon={<Compass className="h-3.5 w-3.5" />}
          label="Configurar"
          color={J.cream}
        />
        <span
          aria-hidden
          className="h-px w-6 shrink-0 md:w-10"
          style={{ background: `linear-gradient(90deg, ${J.cream}66, ${J.green}88)` }}
        />
        <WelcomeChip icon={<Moon className="h-3.5 w-3.5" />} label="Activar" color={J.green} />
      </div>
    </div>
  );
}

function WelcomeChip({
  icon,
  label,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  color: string;
}) {
  return (
    <div
      className="inline-flex items-center gap-2 rounded-[7px] border px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.16em]"
      style={{ borderColor: `${color}55`, background: `${color}0d` }}
    >
      <span style={{ color }}>{icon}</span>
      <span className="text-foreground/90">{label}</span>
    </div>
  );
}

// ---------- Fase 1: Hazlo tuyo (nombre + foto) ----------

async function fileToCompressedDataUrl(file: File, maxSize = 256, quality = 0.85): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("No se pudo decodificar la imagen"));
    i.src = dataUrl;
  });

  // Si ya es chica y pesa menos de ~512KB, se guarda tal cual
  if (img.width <= maxSize && img.height <= maxSize && dataUrl.length < 512 * 1024) {
    return dataUrl;
  }

  // Crop cuadrado centrado y reescala a maxSize
  const side = Math.min(img.width, img.height);
  const sx = (img.width - side) / 2;
  const sy = (img.height - side) / 2;
  const canvas = document.createElement("canvas");
  canvas.width = maxSize;
  canvas.height = maxSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, sx, sy, side, side, 0, 0, maxSize, maxSize);
  return canvas.toDataURL("image/jpeg", quality);
}

function StepPersonalize() {
  const [name, setName] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Hidrata nombre + avatar desde localStorage al montar
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const existingName = window.localStorage.getItem(OPERATOR_NAME_KEY);
      if (existingName) setName(existingName);
      const existing = window.localStorage.getItem(AVATAR_STORAGE_KEY);
      if (existing) setPreview(existing);
    } catch {}
  }, []);

  // Persiste el nombre en cada keystroke (payload mínimo) + StorageEvent
  // sintético same-window: el saludo del dashboard de fondo se actualiza EN
  // VIVO mientras tipeas.
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const trimmed = name.trim();
      if (trimmed) {
        window.localStorage.setItem(OPERATOR_NAME_KEY, trimmed);
      } else {
        window.localStorage.removeItem(OPERATOR_NAME_KEY);
      }
      window.dispatchEvent(
        new StorageEvent("storage", { key: OPERATOR_NAME_KEY, newValue: trimmed || null }),
      );
    } catch {}
  }, [name]);

  const handleFile = useCallback(async (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Eso no parece una imagen.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      window.localStorage.setItem(AVATAR_STORAGE_KEY, dataUrl);
      try {
        window.dispatchEvent(
          new StorageEvent("storage", { key: AVATAR_STORAGE_KEY, newValue: dataUrl }),
        );
      } catch {}
      setPreview(dataUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos procesar esa imagen.");
    } finally {
      setBusy(false);
    }
  }, []);

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    void handleFile(f);
    if (inputRef.current) inputRef.current.value = "";
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    void handleFile(f);
  };

  const onClear = () => {
    try {
      window.localStorage.removeItem(AVATAR_STORAGE_KEY);
      window.dispatchEvent(
        new StorageEvent("storage", { key: AVATAR_STORAGE_KEY, newValue: null }),
      );
    } catch {}
    setPreview(null);
  };

  return (
    <div>
      <Eyebrow>Hazlo tuyo</Eyebrow>
      <H1>Qué tal.</H1>
      <Sub>
        Cómo te llamamos y tu foto. Ambos se guardan solo en tu navegador — nada sale de este
        dispositivo. Omite cualquiera si prefieres los defaults.
      </Sub>

      {/* Nombre */}
      <label className="mb-7 block">
        <span className="mb-2 block font-mono text-[9.5px] uppercase tracking-[0.2em] text-muted-foreground">
          Tu nombre
        </span>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Imperial"
          autoComplete="given-name"
          spellCheck={false}
          className="focus-orange w-full rounded-[10px] border px-4 py-3.5 text-base transition-colors placeholder:text-muted-foreground/55"
          style={{
            background: "rgba(5,5,5,0.5)",
            borderColor: "var(--line)",
            caretColor: "var(--gold)",
          }}
        />
        <span className="mt-2 block text-[11px] text-muted-foreground">
          Te saludaremos con este nombre en el dashboard. Por defecto es "Imperial".
        </span>
      </label>

      {/* Foto */}
      <div className="mb-2.5 font-mono text-[9.5px] uppercase tracking-[0.2em] text-muted-foreground">
        Tu foto
      </div>

      {preview ? (
        <div
          className="j-card-corner relative mb-4 rounded-[12px] border p-6"
          style={{
            background: "var(--hud-panel)",
            borderColor: "color-mix(in oklab, var(--gold) 35%, transparent)",
          }}
        >
          <div className="flex items-center gap-5">
            <div
              className="relative h-24 w-24 shrink-0 overflow-hidden rounded-full"
              style={{
                boxShadow: `0 0 0 2px ${J.gold}cc, 0 0 0 6px ${J.gold}22, 0 12px 32px -8px ${J.gold}55`,
              }}
            >
              <img src={preview} alt="Tu avatar" className="h-full w-full object-cover" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-1 text-sm font-semibold tracking-tight">Se ve bien.</div>
              <div className="mb-3 text-[12px] leading-relaxed text-muted-foreground">
                Guardado local — solo este navegador lo ve.
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[12px] transition-colors hover:border-gold hover:bg-white/5"
                  style={{ borderColor: "var(--line)" }}
                >
                  <Upload className="h-3.5 w-3.5" /> Reemplazar
                </button>
                <button
                  type="button"
                  onClick={onClear}
                  className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[12px] text-muted-foreground transition-colors hover:border-gold hover:bg-white/5"
                  style={{ borderColor: "var(--line)" }}
                >
                  <X className="h-3.5 w-3.5" /> Quitar
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={busy ? -1 : 0}
          aria-disabled={busy}
          onClick={() => {
            if (busy) return;
            inputRef.current?.click();
          }}
          onKeyDown={(e) => {
            if (busy) return;
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className="mb-4 cursor-pointer rounded-[12px] border-2 border-dashed p-10 text-center transition-all"
          style={{
            borderColor: dragOver ? J.gold : "color-mix(in oklab, var(--gold) 25%, transparent)",
            background: dragOver
              ? `radial-gradient(ellipse 60% 80% at 50% 30%, ${J.gold}1f 0%, transparent 70%), ${J.gold}0a`
              : `radial-gradient(ellipse 80% 80% at 50% 0%, ${J.gold}0d 0%, transparent 65%), rgba(255,255,255,0.012)`,
            boxShadow: dragOver
              ? `0 0 0 4px ${J.gold}1a, inset 0 0 0 1px ${J.gold}30`
              : "inset 0 0 0 1px rgba(255,255,255,0.02)",
          }}
        >
          <div
            className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full"
            style={{
              background: `linear-gradient(135deg, ${J.gold}26, ${J.gold}10)`,
              color: J.gold,
              boxShadow: `inset 0 0 0 1px ${J.gold}40, 0 8px 24px -8px ${J.gold}66`,
            }}
          >
            {busy ? <Sparkles className="h-7 w-7 animate-pulse" /> : <User className="h-7 w-7" />}
          </div>
          <div className="mb-1.5 text-sm font-semibold tracking-tight">
            {busy ? "Procesando…" : "Arrastra una foto aquí o toca para elegir una"}
          </div>
          <div className="text-[12px] leading-relaxed text-muted-foreground">
            JPG, PNG o WEBP. Reducimos a 256×256 antes de guardar — tu archivo nunca sale del
            navegador.
          </div>
          {error && (
            <div className="mt-3 text-[12px]" style={{ color: "var(--destructive)" }}>
              {error}
            </div>
          )}
        </div>
      )}

      <input ref={inputRef} type="file" accept="image/*" onChange={onPick} className="hidden" />
    </div>
  );
}

// ---------- Fase 2: Detectar herramientas ----------

function ToolIcon({ tool, size = 34 }: { tool: ToolDef; size?: number }) {
  return (
    <img
      src={tool.iconUrl}
      alt=""
      width={size}
      height={size}
      className="rounded-lg object-contain"
      style={{
        background: "rgba(255,255,255,0.05)",
        padding: 5,
        boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)",
      }}
    />
  );
}

// Registro de escaneo — el feed `finds` del v1 revivido como log JARVIS.
// Deriva strings SOLO de data real de live-data; cualquier línea sin dato se
// omite (cero números inventados). En demo muestra la instrucción honesta;
// mientras live-data está en vuelo no muestra nada (evita flashear "no hay
// escaneo" antes de saber la verdad).
function buildScanLines(ld: any): string[] {
  if (ld?.__loading === true) return [];
  const lines: string[] = [];
  if (ld?.isExample === true) {
    lines.push("Aún no hay escaneo real — corre `bun run setup` en tu terminal");
    return lines;
  }
  const projects = Number(ld?.summary?.projectsTracked ?? 0);
  const messages = Number(ld?.summary?.totalAssistantMessages ?? 0);
  if (projects > 0) {
    lines.push(`${projects} proyectos de Claude · ${messages.toLocaleString("es")} mensajes`);
  }
  const memFiles = Number(ld?.memory?.stats?.totalFiles ?? 0);
  const memWs = Number(ld?.memory?.stats?.totalWorkspaces ?? 0);
  const pcIdx = Number(ld?.memory?.stats?.pineconeIndexes ?? 0);
  const pcVec = Number(ld?.memory?.stats?.totalVectors ?? 0);
  if (memFiles > 0) lines.push(`${memFiles} archivos de memoria`);
  if (memWs > 0) lines.push(`${memWs} workspaces`);
  if (pcIdx > 0) {
    lines.push(`${pcIdx} índices de Pinecone (${pcVec.toLocaleString("es")} vectores)`);
  }
  const dreamCount = Array.isArray(ld?.dream?.prescriptions) ? ld.dream.prescriptions.length : 0;
  if (dreamCount > 0) lines.push(`Último Sueño: ${dreamCount} prescripciones`);
  const subs: string[] = [];
  if (ld?.subscriptions?.claude?.authMode) subs.push("Claude");
  if (ld?.subscriptions?.chatgpt?.present) subs.push("ChatGPT");
  if (ld?.subscriptions?.openrouter?.label) subs.push("OpenRouter");
  if (ld?.subscriptions?.openclaw?.lastTouchedAt) subs.push("OpenClaw");
  if (subs.length > 0) lines.push(`Suscripciones: ${subs.join(" · ")}`);
  const value7d = Number(ld?.summary?.valueExtracted7d ?? 0);
  if (value7d > 0) {
    lines.push(
      `Gasto en tokens equivalente a API: $${Math.round(value7d).toLocaleString("es")} (últimos 7d)`,
    );
  }
  return lines;
}

function StepDetect({
  config,
  updateConfig,
}: {
  config: ConfigShape;
  updateConfig: (patch: (prev: ConfigShape) => { next: ConfigShape; flashed: string[] }) => void;
}) {
  const [showAddModal, setShowAddModal] = useState(false);
  const stepLd = useLiveData();
  const enabledCount = Object.values(config.tools).filter((t) => t?.enabled).length;

  // Detección runtime de OpenClaw — el aggregator recién lo ve cuando el
  // usuario corrió el CLI (que escribe ~/.openclaw/openclaw.json), pero el
  // dashboard ya lo detecta en vivo vía /__openclaw_status. Lo espejamos acá
  // para que un install fresco con OpenClaw corriendo muestre "Detectado"
  // aunque el aggregator no lo haya capturado. null = fetch en vuelo.
  const [openclawLive, setOpenclawLive] = useState<boolean | null>(null);

  // Mismo espejo runtime para Hermes — /__hermes_status shell-outea al CLI
  // `hermes`. null = fetch en vuelo.
  const [hermesLive, setHermesLive] = useState<boolean | null>(null);

  // Fetch de OpenClaw: una vez por mount. Independiente de si `bun run
  // aggregate` corrió — un install fresco detecta OpenClaw antes de que
  // live-data.json exista.
  useEffect(() => {
    let cancelled = false;
    fetch("/__openclaw_status")
      .then((r) => (r.ok ? r.json() : null))
      .then((o) => {
        if (cancelled) return;
        const installed = o?.installed === true;
        setOpenclawLive(installed);
        if (installed) {
          // Auto-tick del toggle para que el usuario no tenga que acordarse
          // de encenderlo tras ver aparecer el badge "Detectado". Guard
          // funcional: solo enciende si estaba apagado, y jamás pisa un "off"
          // que vino de una config guardada o de un toggle manual.
          updateConfig((prev: ConfigShape) => {
            if (
              prev.tools.openclaw?.enabled ||
              STORED_TOOL_DECISIONS.has("openclaw") ||
              USER_TOUCHED_TOOLS.has("openclaw")
            ) {
              return { next: prev, flashed: [] };
            }
            return {
              next: {
                ...prev,
                tools: {
                  ...prev.tools,
                  openclaw: { ...(prev.tools.openclaw ?? {}), enabled: true },
                },
              },
              flashed: ["tools.openclaw.enabled"],
            };
          });
        }
      })
      .catch(() => {
        if (!cancelled) setOpenclawLive(false);
      });
    return () => {
      cancelled = true;
    };
    // Dependemos deliberadamente de que el fetch dispare una vez por mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Hermes recibe el mismo check runtime. A diferencia de OpenClaw, una
  // respuesta negativa NO fuerza "missing" — el aggregator puede conocer un
  // install en disco; solo una respuesta positiva pisa el snapshot.
  useEffect(() => {
    let cancelled = false;
    fetch("/__hermes_status")
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => {
        if (cancelled) return;
        setHermesLive(h?.installed === true);
      })
      .catch(() => {
        if (!cancelled) setHermesLive(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // La detección viene SIEMPRE del snapshot del aggregator (live-data.json,
  // escrito cuando el usuario corrió `bun run setup` en terminal) — sin
  // sidecar, sin fetch de datos frescos.
  const activeDetection: DetectionShape | null = DETECTION;

  // Resuelve el estado efectivo de cada tool con la data de detección viva.
  const resolveStatus = (tool: ToolDef): ToolStatus => {
    // OpenClaw no tiene entry en TOOL_DETECTION_KEY ni flag hidratado —
    // cae al endpoint runtime. Mientras el fetch vuela (null), defer a la
    // señal de suscripción del aggregator para no parpadear a "No
    // encontrado" en un install previamente detectado.
    if (tool.key === "openclaw") {
      if (openclawLive !== null) return openclawLive ? "detected" : "missing";
      const aggSeen = !!stepLd?.subscriptions?.openclaw?.lastTouchedAt;
      if (aggSeen) return "detected";
    }
    // Un Hermes vivo gana sobre un snapshot stale del aggregator; si no,
    // cae al contrato de detección.
    if (tool.key === "hermes" && hermesLive === true) return "detected";
    // Primero la data fresca de detección
    if (activeDetection) {
      const k = TOOL_DETECTION_KEY[tool.key];
      if (k) {
        const entry = activeDetection.apps[k] as AppDetectionEntry | undefined;
        if (entry) return entry.detected ? "detected" : "missing";
      }
    }
    return isToolReallyDetected(tool) ? "detected" : "missing";
  };

  // Las señales de detección pueden aterrizar DESPUÉS de que
  // buildInitialConfig corrió (la config se arma en el primer render,
  // live-data hidrata async), dejando tools recién detectadas con el toggle
  // apagado bajo un badge "Detectado". Re-aplicamos la misma política acá
  // cuando llega una señal: enciende detectadas que defaultean on. Solo
  // ENCIENDE, y jamás una que el usuario ya tocó a mano.
  useEffect(() => {
    const toEnable = TOOLS.filter(
      (t) =>
        t.defaultOnIfDetected &&
        !USER_TOUCHED_TOOLS.has(t.key) &&
        // Un "off" que vino de la config instalada o del borrador es una
        // decisión previa del usuario — no se revierte por re-detección.
        !STORED_TOOL_DECISIONS.has(t.key) &&
        !config.tools[t.key]?.enabled &&
        resolveStatus(t) === "detected",
    );
    if (toEnable.length === 0) return;
    updateConfig((prev: ConfigShape) => {
      const nextTools = { ...prev.tools };
      for (const t of toEnable) {
        nextTools[t.key] = { ...(nextTools[t.key] ?? {}), enabled: true };
      }
      return {
        next: { ...prev, tools: nextTools },
        flashed: toEnable.map((t) => `tools.${t.key}.enabled`),
      };
    });
    // Keyed deliberadamente SOLO a las señales de detección — agregar
    // `config` re-correría en cada toggle, y el touched-set ya guarda la
    // intención del usuario.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepLd, openclawLive, hermesLive]);

  const detectedCount = TOOLS.filter((t) => resolveStatus(t) === "detected").length;

  const toggle = (tool: ToolDef) => {
    USER_TOUCHED_TOOLS.add(tool.key);
    updateConfig((prev: ConfigShape) => {
      const cur = prev.tools[tool.key];
      const nextTools = {
        ...prev.tools,
        [tool.key]: { ...cur, enabled: !cur?.enabled },
      };
      return { next: { ...prev, tools: nextTools }, flashed: [`tools.${tool.key}.enabled`] };
    });
  };

  if (detectedCount === 0) {
    return (
      <div>
        <Eyebrow>Detectar herramientas</Eyebrow>
        <H1>Aún no detectamos nada.</H1>
        <Sub>
          No encontramos Claude Code, Codex, ni otras herramientas conocidas. Instala alguna y
          vuelve — el wizard la detectará automáticamente.
        </Sub>
        <div
          className="rounded-[12px] border border-dashed p-10 text-center"
          style={{
            borderColor: "color-mix(in oklab, var(--gold) 30%, transparent)",
            background: "var(--hud-panel)",
          }}
        >
          <a
            href="https://claude.ai/code"
            className="font-mono text-sm text-gold transition-colors hover:text-gold-hi"
          >
            ¿Instalar Claude Code primero?
          </a>
        </div>
      </div>
    );
  }

  const detected = TOOLS.filter((t) => resolveStatus(t) !== "missing");
  const missing = TOOLS.filter((t) => resolveStatus(t) === "missing");

  const renderCard = (tool: ToolDef) => {
    const enabled = !!config.tools[tool.key]?.enabled;
    const status = resolveStatus(tool);
    const real = detectionForTool(tool);
    const isDetected = status === "detected";
    // Una tool detectada por runtime (OpenClaw/Hermes en vivo) puede no
    // tener entry positivo del aggregator — jamás mostramos su label "No
    // encontrado" dentro de un badge verde.
    const badge = isDetected
      ? {
          color: J.green,
          bg: "rgba(54,217,138,0.12)",
          label: real?.detected ? real.label : "Detectado",
        }
      : {
          color: "var(--muted-foreground)",
          bg: "rgba(255,255,255,0.05)",
          label: "No encontrado",
        };
    const sub = real?.meta;

    // Detectada + habilitada = tile con borde/glow verde. Habilitada sin
    // detección = acento dorado. Apagada = tenue. El acento izquierdo hace
    // que "habilitada" se lea como estado deliberado.
    return (
      <div
        key={tool.key}
        role="button"
        tabIndex={0}
        onClick={() => toggle(tool)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle(tool);
          }
        }}
        aria-pressed={enabled}
        className="j-card-corner relative cursor-pointer overflow-hidden rounded-[10px] border p-4 text-left transition-all select-none hover:border-gold"
        style={{
          background: enabled
            ? isDetected
              ? "linear-gradient(120deg, rgba(54,217,138,0.07), transparent 60%), var(--hud-panel)"
              : "var(--hud-panel)"
            : "rgba(255,255,255,0.015)",
          borderColor: enabled
            ? isDetected
              ? "rgba(54,217,138,0.4)"
              : "color-mix(in oklab, var(--gold) 35%, transparent)"
            : "var(--line)",
          boxShadow: enabled && isDetected ? "0 6px 18px -12px rgba(54,217,138,0.55)" : undefined,
        }}
      >
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 w-[3px]"
          style={{
            background: enabled ? (isDetected ? "var(--ok)" : "var(--gold)") : "transparent",
          }}
        />
        <div className="mb-3 flex items-start justify-between">
          <ToolIcon tool={tool} />
          <JToggle checked={enabled} onChange={() => toggle(tool)} stop />
        </div>
        <div className="text-sm font-semibold tracking-tight text-foreground">{tool.name}</div>
        <div
          className="mt-2 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider"
          style={{ background: badge.bg, color: badge.color }}
        >
          {badge.label}
        </div>
        {sub && (
          <div className="mt-2 truncate font-mono text-[10.5px] text-muted-foreground">{sub}</div>
        )}
      </div>
    );
  };

  return (
    <div>
      <Eyebrow>Detectar herramientas</Eyebrow>
      <H1>Encontramos esto en tu máquina.</H1>
      <Sub>
        Vigilamos las que marques. {enabledCount} de {TOOLS.length} habilitadas.
      </Sub>

      {/* Registro de escaneo — data real del último escaneo local (feed
          `finds` revivido). Sin data real, la línea se omite. */}
      <ScanLog lines={buildScanLines(stepLd)} />

      {/* Strip de resultados — confirmación de que el escaneo vio tus
          editores, CLIs y terminales. */}
      <DetectionResults />

      <SectionLabel>
        En tu máquina <span className="text-muted-foreground/60">· {detected.length}</span>
      </SectionLabel>
      <div className="mb-6 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {detected.map(renderCard)}
      </div>

      {missing.length > 0 && (
        <>
          <SectionLabel muted>
            Sin detectar <span className="text-muted-foreground/60">· {missing.length}</span>
          </SectionLabel>
          <div className="mb-6 grid grid-cols-1 gap-3 opacity-75 md:grid-cols-2 lg:grid-cols-3">
            {missing.map(renderCard)}
          </div>
        </>
      )}

      <button
        onClick={() => setShowAddModal(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed px-3 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground transition-colors hover:border-gold hover:text-foreground"
        style={{ borderColor: "color-mix(in oklab, var(--gold) 30%, transparent)" }}
      >
        <Plus className="h-3.5 w-3.5" /> Agregar otra herramienta manualmente
      </button>

      {showAddModal && <AddToolModal onClose={() => setShowAddModal(false)} />}
    </div>
  );
}

// ---------- Strip de resultados de detección (Fase 2) ----------
//
// Renderiza los resultados reales del escaneo: Editores de IA / CLIs de IA /
// Terminales. Detectadas expandidas; las "sin detectar" colapsadas tras un
// chip "+N sin detectar" para que la sección quede visualmente quieta.

interface DetectionRowSpec {
  key: string;
  name: string;
  iconUrl: string;
}

const EDITOR_SPECS: DetectionRowSpec[] = [
  { key: "claudeApp", name: "Claude.app", iconUrl: claudeLogo },
  { key: "cursor", name: "Cursor", iconUrl: cursorLogo },
  { key: "vscode", name: "VS Code", iconUrl: vscodeLogo },
  { key: "vscodeInsiders", name: "VS Code Insiders", iconUrl: vscodeLogo },
  { key: "zed", name: "Zed", iconUrl: zedLogo },
  { key: "windsurf", name: "Windsurf", iconUrl: windsurfLogo },
  { key: "jetbrains", name: "JetBrains", iconUrl: jetbrainsLogo },
  { key: "antigravity", name: "AntiGravity", iconUrl: antigravityLogo },
];

const CLI_SPECS: DetectionRowSpec[] = [
  { key: "claudeCode", name: "Claude Code", iconUrl: claudeLogo },
  { key: "codex", name: "OpenAI Codex", iconUrl: codexLogo },
  { key: "aider", name: "Aider", iconUrl: aiderLogo },
  { key: "cody", name: "Cody", iconUrl: codyLogo },
  { key: "copilotCli", name: "Copilot CLI", iconUrl: copilotLogo },
  { key: "goose", name: "Goose", iconUrl: gooseLogo },
  { key: "continueCli", name: "Continue.dev", iconUrl: continueLogo },
  { key: "geminiCli", name: "Gemini CLI", iconUrl: geminiLogo },
];

const TERMINAL_SPECS: { key: string; name: string }[] = [
  { key: "warp", name: "Warp" },
  { key: "ghostty", name: "Ghostty" },
  { key: "iterm", name: "iTerm2" },
  { key: "hyper", name: "Hyper" },
  { key: "alacritty", name: "Alacritty" },
  { key: "wezterm", name: "WezTerm" },
  { key: "tabby", name: "Tabby" },
  { key: "appleTerminal", name: "Apple Terminal" },
];

function DetectionResults() {
  const [showHiddenEditors, setShowHiddenEditors] = useState(false);
  const [showHiddenCLIs, setShowHiddenCLIs] = useState(false);
  const [showHiddenTerminals, setShowHiddenTerminals] = useState(false);

  if (!DETECTION) return null;

  // Demo-data miente sobre todo — en demo la sección se renderiza pero
  // todas las cards quedan en "No encontrado" (un clone fresco jamás ve
  // detección falsa).
  const editorEntries = EDITOR_SPECS.map((s) => ({
    spec: s,
    entry: (DETECTION?.apps as any)?.[s.key] as AppDetectionEntry | undefined,
  }));
  const cliEntries = CLI_SPECS.map((s) => ({
    spec: s,
    entry: (DETECTION?.apps as any)?.[s.key] as AppDetectionEntry | undefined,
  }));
  const terminalEntries = TERMINAL_SPECS.map((s) => ({
    spec: s,
    entry: DETECTION?.apps?.terminals?.installed?.[
      s.key as keyof TerminalDetections["installed"]
    ] as AppDetectionEntry | undefined,
  }));

  const currentTerminal = DETECTION?.apps?.terminals?.current;

  const isDetected = (e: AppDetectionEntry | undefined) => !IS_DEMO_DATA && !!e?.detected;

  const detectedEditors = editorEntries.filter(({ entry }) => isDetected(entry));
  const missingEditors = editorEntries.filter(({ entry }) => !isDetected(entry));
  const detectedCLIs = cliEntries.filter(({ entry }) => isDetected(entry));
  const missingCLIs = cliEntries.filter(({ entry }) => !isDetected(entry));
  const detectedTerms = terminalEntries.filter(({ entry }) => isDetected(entry));
  const missingTerms = terminalEntries.filter(({ entry }) => !isDetected(entry));

  return (
    <div
      className="mb-7 rounded-[10px] border p-5"
      style={{ borderColor: "var(--line)", background: "rgba(5,5,5,0.35)" }}
    >
      <div className="mb-4 font-mono text-[9.5px] uppercase tracking-[0.2em] text-muted-foreground">
        Resultados del escaneo
      </div>

      <DetectionGroup
        title="Editores de IA"
        detected={detectedEditors.map(({ spec, entry }) => (
          <DetectionCard
            key={spec.key}
            iconUrl={spec.iconUrl}
            name={spec.name}
            detected
            version={entry?.version}
            path={entry?.path}
          />
        ))}
        missing={missingEditors.map(({ spec, entry }) => (
          <DetectionCard
            key={spec.key}
            iconUrl={spec.iconUrl}
            name={spec.name}
            detected={false}
            version={entry?.version}
            path={entry?.path}
          />
        ))}
        showHidden={showHiddenEditors}
        setShowHidden={setShowHiddenEditors}
      />

      <DetectionGroup
        title="CLIs de IA"
        detected={detectedCLIs.map(({ spec, entry }) => (
          <DetectionCard
            key={spec.key}
            iconUrl={spec.iconUrl}
            name={spec.name}
            detected
            version={entry?.version}
            path={entry?.path}
          />
        ))}
        missing={missingCLIs.map(({ spec, entry }) => (
          <DetectionCard
            key={spec.key}
            iconUrl={spec.iconUrl}
            name={spec.name}
            detected={false}
            version={entry?.version}
            path={entry?.path}
          />
        ))}
        showHidden={showHiddenCLIs}
        setShowHidden={setShowHiddenCLIs}
      />

      {/* Terminales: antepone el shell actual si se conoce. */}
      <DetectionGroup
        title="Terminales"
        detected={[
          ...(currentTerminal?.detected && currentTerminal?.name && !IS_DEMO_DATA
            ? [
                <DetectionCard
                  key="__current__"
                  iconText="●"
                  iconColor={J.green}
                  name={`${currentTerminal.name} (current)`}
                  detected
                />,
              ]
            : []),
          ...detectedTerms.map(({ spec, entry }) => (
            <DetectionCard
              key={spec.key}
              iconText="▱"
              iconColor={J.blue}
              name={spec.name}
              detected
              path={entry?.path}
              version={entry?.version}
            />
          )),
        ]}
        missing={missingTerms.map(({ spec, entry }) => (
          <DetectionCard
            key={spec.key}
            iconText="▱"
            iconColor="var(--muted-foreground)"
            name={spec.name}
            detected={false}
            path={entry?.path}
            version={entry?.version}
          />
        ))}
        showHidden={showHiddenTerminals}
        setShowHidden={setShowHiddenTerminals}
      />
    </div>
  );
}

function DetectionGroup({
  title,
  detected,
  missing,
  showHidden,
  setShowHidden,
}: {
  title: string;
  detected: React.ReactNode[];
  missing: React.ReactNode[];
  showHidden: boolean;
  setShowHidden: (v: boolean) => void;
}) {
  if (detected.length === 0 && missing.length === 0) return null;
  return (
    <div className="mb-5 last:mb-0">
      <div className="mb-2 flex items-center justify-between">
        <div className="text-[11px] font-semibold tracking-wide text-foreground/85 uppercase">
          {title}
        </div>
        <div className="font-mono text-[10px] tabular-nums text-muted-foreground/70">
          {detected.length} detectada{detected.length === 1 ? "" : "s"}
        </div>
      </div>

      {detected.length > 0 ? (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">{detected}</div>
      ) : (
        <div className="text-[11px] text-muted-foreground/70 italic">Ninguna detectada.</div>
      )}

      {missing.length > 0 && (
        <>
          {!showHidden ? (
            <button
              onClick={() => setShowHidden(true)}
              className="mt-2 inline-flex items-center gap-1 rounded-full border px-2 py-1 font-mono text-[9.5px] uppercase tracking-wider text-muted-foreground/70 transition-colors hover:border-gold hover:text-foreground/80"
              style={{ borderColor: "var(--line)" }}
            >
              <Plus className="h-3 w-3" /> {missing.length} sin detectar
            </button>
          ) : (
            <>
              <div className="mt-3 grid grid-cols-1 gap-2 opacity-60 md:grid-cols-2">{missing}</div>
              <button
                onClick={() => setShowHidden(false)}
                className="mt-2 font-mono text-[9.5px] uppercase tracking-wider text-muted-foreground/70 hover:text-foreground/80"
              >
                Ocultar
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}

function DetectionCard({
  iconUrl,
  iconText,
  iconColor,
  name,
  detected,
  version,
  path,
}: {
  iconUrl?: string;
  iconText?: string;
  iconColor?: string;
  name: string;
  detected: boolean;
  version?: string;
  path?: string;
}) {
  // Sin path real no hay línea de meta — nada de "—" decorativo.
  const meta = path;
  const versionLabel = version ? (version.startsWith("v") ? version : `v${version}`) : null;
  return (
    <div
      className="flex items-center gap-3 rounded-[9px] border px-3 py-2"
      style={{
        borderColor: detected ? `${J.green}33` : "rgba(255,255,255,0.06)",
        background: detected ? `${J.green}08` : "rgba(255,255,255,0.02)",
      }}
    >
      {iconUrl ? (
        <img
          src={iconUrl}
          alt=""
          width={22}
          height={22}
          className="shrink-0 rounded-md object-contain"
          style={{ background: "rgba(255,255,255,0.05)", padding: 2 }}
        />
      ) : (
        <div
          className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-md font-mono font-bold"
          style={{
            background: "rgba(255,255,255,0.05)",
            color: iconColor ?? "var(--muted-foreground)",
            fontSize: 11,
          }}
        >
          {iconText ?? "·"}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <div className="truncate text-[12px] font-medium tracking-tight">{name}</div>
          <span
            className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-wider"
            style={{
              background: detected ? `${J.green}1a` : "rgba(255,255,255,0.05)",
              color: detected ? J.green : "var(--muted-foreground)",
            }}
          >
            {detected
              ? versionLabel
                ? `Detectado · ${versionLabel}`
                : "Detectado"
              : "No encontrado"}
          </span>
        </div>
        {detected && meta && (
          <div className="truncate font-mono text-[10px] text-muted-foreground/70">{meta}</div>
        )}
      </div>
    </div>
  );
}

// Modal decorativo "agregar herramienta" — inputs sin estado; el botón solo
// cierra. NO fabricar funcionalidad ni datos acá (contrato del mapa).
function AddToolModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-in fade-in zoom-in-95 relative w-full max-w-md overflow-hidden rounded-[12px] border p-5"
        style={{
          background: "#0a0a08",
          borderColor: "color-mix(in oklab, var(--gold) 25%, transparent)",
          boxShadow: "0 24px 64px -16px rgba(0,0,0,0.7)",
        }}
      >
        <StageCorners className="m-1" />
        <div className="mb-4 flex items-center justify-between">
          <div className="text-base font-semibold">Agregar herramienta manualmente</div>
          <button onClick={onClose} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="font-mono text-[9.5px] uppercase tracking-wider text-muted-foreground">
              Nombre
            </label>
            <input
              className="focus-orange mt-1 w-full rounded-md border px-3 py-2 text-sm"
              style={{ background: "rgba(5,5,5,0.5)", borderColor: "var(--line)" }}
              placeholder="Mi herramienta"
            />
          </div>
          <div>
            <label className="font-mono text-[9.5px] uppercase tracking-wider text-muted-foreground">
              Ruta
            </label>
            <input
              className="focus-orange mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm"
              style={{ background: "rgba(5,5,5,0.5)", borderColor: "var(--line)" }}
              placeholder="~/.miherramienta"
            />
          </div>
          <button
            onClick={onClose}
            className="mt-2 w-full rounded-md px-4 py-2 text-sm font-semibold"
            style={GOLD_BTN_STYLE}
          >
            Agregar herramienta
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------- Fase 3: Memoria (Pinecone / Obsidian / Notion / Logseq) ----------

// Qué desbloquea cada store — se muestra para explicar POR QUÉ conectarlo.
const MEMORY_BLURB: Record<"pinecone" | "obsidian" | "notion" | "logseq", string> = {
  pinecone:
    "Base de datos vectorial para embeddings. Permite que el dashboard lea tu memoria de largo plazo.",
  obsidian: "App de notas markdown local. Indexamos tu vault al grafo de memoria.",
  notion: "Si guardas specs y decisiones en Notion, los traemos al grafo.",
  logseq: "Outliner en red. Misma idea que Obsidian — bloques markdown local-first.",
};

function StepMemoryConnect({
  config,
  updateConfig,
}: {
  config: ConfigShape;
  updateConfig: (patch: (prev: ConfigShape) => { next: ConfigShape; flashed: string[] }) => void;
}) {
  // El placeholder de carga de useLiveData trae memoryStores:{} (objeto
  // vacío) — lo tratamos como "sin escaneo" igual que null para no crashear
  // leyendo stores.pinecone.detected antes de hidratar.
  const rawStores = DETECTION?.memoryStores;
  const stores =
    rawStores && rawStores.pinecone && rawStores.obsidian && rawStores.notion && rawStores.logseq
      ? rawStores
      : null;
  const envKeys = config.envKeys ?? {};
  const envPresent = DETECTION?.envKeysPresent ?? [];
  const pineconeAlreadyInEnv = envPresent.includes("PINECONE_API_KEY");
  const notionAlreadyInEnv =
    envPresent.includes("NOTION_TOKEN") || envPresent.includes("NOTION_API_KEY");
  const [connectedKeys, setConnectedKeys] = useState<Record<string, boolean>>({});

  const setEnvKey = (name: string, value: string) => {
    updateConfig((prev) => {
      const cur = prev.envKeys ?? {};
      return {
        next: { ...prev, envKeys: { ...cur, [name]: value } },
        flashed: [`envKeys.${name}`],
      };
    });
  };

  const connectEnvKey = (name: string) => {
    const value = (envKeys[name] ?? "").trim();
    if (!value) return;
    setEnvKey(name, value);
    setConnectedKeys((prev) => ({ ...prev, [name]: true }));
  };

  const setObsidianPath = (path: string) => {
    updateConfig((prev) => ({
      next: {
        ...prev,
        memory: { ...(prev.memory ?? { sources: [] }), primaryPath: path },
      },
      flashed: ["memory.primaryPath"],
    }));
  };

  const obsidianPath = config.memory?.primaryPath ?? "";
  const pineconeKeySaved = Boolean(
    stores && (stores.pinecone.hasKey || pineconeAlreadyInEnv || connectedKeys.PINECONE_API_KEY),
  );
  const pineconeNeedsKey = !pineconeKeySaved;
  const notionTokenSaved = Boolean(
    stores && (stores.notion.hasToken || notionAlreadyInEnv || connectedKeys.NOTION_TOKEN),
  );
  const notionNeedsToken = !notionTokenSaved;

  return (
    <div>
      <Eyebrow>Memoria</Eyebrow>
      <H1>Conecta tu memoria.</H1>
      <Sub>
        Estos son los stores que Motor lee para tu constelación de memoria. Lo que no detectemos
        automáticamente lo puedes apuntar a mano.
      </Sub>

      {!stores ? (
        <div
          className="rounded-[12px] border border-dashed p-6 text-sm leading-relaxed text-muted-foreground"
          style={{
            borderColor: "color-mix(in oklab, var(--gold) 30%, transparent)",
            background: "var(--hud-panel)",
          }}
        >
          Aún no escaneamos tu máquina. Vuelve al paso anterior y deja que termine — cuando la
          detección corra, aquí verás tus stores de memoria reales.
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* Pinecone — card de detección + API key inline */}
          <MemoryStoreCard
            name="Pinecone"
            iconUrl={pineconeLogo}
            blurb={MEMORY_BLURB.pinecone}
            badgeLabel={
              stores.pinecone.detected && pineconeKeySaved
                ? "Conectado"
                : pineconeKeySaved
                  ? "Clave guardada"
                  : "Conectar"
            }
            badgeTone={
              stores.pinecone.detected && pineconeNeedsKey
                ? "attention"
                : pineconeKeySaved
                  ? "success"
                  : "action"
            }
            statusLine={
              stores.pinecone.detected && pineconeKeySaved
                ? `${stores.pinecone.indexes ?? 0} índices · ${(stores.pinecone.totalVectors ?? 0).toLocaleString("es")} vectores`
                : pineconeKeySaved
                  ? "Clave guardada. Motor se conectará al activar."
                  : "Pega tu clave API para conectar Pinecone."
            }
          >
            {/* API key inline — sin ella Pinecone no es legible de verdad */}
            <div className="mt-4">
              <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.18em] text-muted-foreground">
                <KeyRound className="h-3 w-3" /> Clave API de Pinecone
                {pineconeAlreadyInEnv && (
                  <span
                    className="ml-1 rounded px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-wider"
                    style={{ background: `${J.green}1f`, color: J.green }}
                  >
                    Ya configurada
                  </span>
                )}
              </div>
              {pineconeKeySaved ? (
                <div
                  className="rounded border px-3 py-2 font-mono text-[11px] text-muted-foreground"
                  style={{ background: "rgba(5,5,5,0.35)", borderColor: "var(--line)" }}
                >
                  {stores.pinecone.detected
                    ? "Clave lista. No hace falta pegarla de nuevo."
                    : "Clave guardada. Verificaremos los índices cuando el escaneo local corra de nuevo."}
                </div>
              ) : (
                <CredentialConnectInput
                  value={envKeys.PINECONE_API_KEY ?? ""}
                  onChange={(v) => setEnvKey("PINECONE_API_KEY", v)}
                  placeholder="pega tu clave API de Pinecone"
                  onConnect={() => connectEnvKey("PINECONE_API_KEY")}
                />
              )}
              <a
                href="https://app.pinecone.io/organizations/-/projects/-/keys"
                target="_blank"
                rel="noreferrer"
                className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-gold"
              >
                Obtener clave <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </MemoryStoreCard>

          {/* Obsidian — detección + ruta manual */}
          <MemoryStoreCard
            name="Obsidian"
            iconUrl={obsidianLogo}
            blurb={MEMORY_BLURB.obsidian}
            badgeLabel={stores.obsidian.detected ? "Detectado" : "Agregar ruta"}
            badgeTone={stores.obsidian.detected ? "success" : "action"}
            statusLine={
              stores.obsidian.detected
                ? `${stores.obsidian.files ?? 0} notas · ${stores.obsidian.vaultPath ?? "~/Documents/Obsidian Vault"}`
                : undefined
            }
          >
            <div className="mt-4">
              <div className="mb-1.5 font-mono text-[9.5px] uppercase tracking-[0.18em] text-muted-foreground">
                {stores.obsidian.detected ? "Ruta del vault (cambiar)" : "¿Dónde está tu vault?"}
              </div>
              <input
                value={obsidianPath}
                onChange={(e) => setObsidianPath(e.target.value)}
                placeholder="~/Documents/MiVault"
                className="focus-orange w-full rounded-[7px] border px-3 py-2 font-mono text-xs transition-colors"
                style={{
                  background: "rgba(5,5,5,0.5)",
                  borderColor: "var(--line)",
                  caretColor: "var(--gold)",
                }}
                spellCheck={false}
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                {stores.obsidian.detected
                  ? "Déjala vacía para usar el vault detectado; escríbela solo si tu vault vive en otra parte."
                  : "Pega la carpeta que contiene tu directorio .obsidian. Déjalo vacío si no usas Obsidian."}
              </p>
              {(stores.obsidian.vaults?.length ?? 0) > 1 && (
                <div className="mt-3 space-y-1">
                  <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-muted-foreground/80">
                    Vaults detectados
                  </div>
                  {stores.obsidian.vaults!.map((vault) => (
                    <button
                      key={vault.path}
                      type="button"
                      onClick={() => setObsidianPath(vault.path)}
                      className="flex w-full items-center justify-between gap-3 rounded-md border px-3 py-1.5 text-left transition-colors hover:border-gold"
                      style={{ background: "rgba(5,5,5,0.35)", borderColor: "var(--line)" }}
                    >
                      <span className="min-w-0 truncate font-mono text-[11px] text-foreground/80">
                        {vault.path}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
                        {vault.files} notas
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </MemoryStoreCard>

          {/* Notion — card de conexión */}
          <MemoryStoreCard
            name="Notion"
            iconUrl={notionLogo}
            blurb={MEMORY_BLURB.notion}
            badgeLabel={
              stores.notion.detected && notionTokenSaved
                ? "Conectado"
                : notionTokenSaved
                  ? "Token guardado"
                  : "Conectar"
            }
            badgeTone={
              stores.notion.detected && notionNeedsToken
                ? "attention"
                : notionTokenSaved
                  ? "success"
                  : "action"
            }
            statusLine={
              stores.notion.detected && notionTokenSaved
                ? "Token de integración listo"
                : notionTokenSaved
                  ? "Token guardado. Motor se conectará al activar."
                  : "Pega tu token de integración para conectar Notion."
            }
          >
            <div className="mt-4">
              <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.18em] text-muted-foreground">
                <KeyRound className="h-3 w-3" /> Token de integración de Notion
                {notionAlreadyInEnv && (
                  <span
                    className="ml-1 rounded px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-wider"
                    style={{ background: `${J.green}1f`, color: J.green }}
                  >
                    Ya configurado
                  </span>
                )}
              </div>
              {notionTokenSaved ? (
                <div
                  className="rounded border px-3 py-2 font-mono text-[11px] text-muted-foreground"
                  style={{ background: "rgba(5,5,5,0.35)", borderColor: "var(--line)" }}
                >
                  {stores.notion.detected
                    ? "Token listo. No hace falta pegarlo de nuevo."
                    : "Token guardado. Verificaremos el workspace cuando el escaneo local corra de nuevo."}
                </div>
              ) : (
                <CredentialConnectInput
                  value={envKeys.NOTION_TOKEN ?? ""}
                  onChange={(v) => setEnvKey("NOTION_TOKEN", v)}
                  placeholder="pega tu token de integración de Notion"
                  onConnect={() => connectEnvKey("NOTION_TOKEN")}
                />
              )}
              <a
                href="https://www.notion.so/profile/integrations"
                target="_blank"
                rel="noreferrer"
                className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-gold"
              >
                Crear integración <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </MemoryStoreCard>

          {/* Logseq es local-only. Si el escaneo no encontró app/config, se
              oculta — no inventamos cards vacías. */}
          {stores.logseq.detected && (
            <MemoryStoreCard
              name="Logseq"
              iconText="L"
              iconColor={J.blue}
              blurb={MEMORY_BLURB.logseq}
              badgeLabel="Detectado"
              badgeTone="success"
              statusLine={stores.logseq.appPath ?? stores.logseq.configPath ?? "Detectado"}
            />
          )}
        </div>
      )}
    </div>
  );
}

function MemoryStoreCard({
  name,
  iconUrl,
  iconText,
  iconColor,
  blurb,
  badgeLabel,
  badgeTone,
  statusLine,
  children,
}: {
  name: string;
  iconUrl?: string;
  iconText?: string;
  iconColor?: string;
  blurb: string;
  badgeLabel: string;
  badgeTone: "success" | "attention" | "action";
  statusLine?: string;
  children?: React.ReactNode;
}) {
  // Los 3 tonos del contrato: success (verde, conectado de verdad),
  // attention (naranja HUD, detectado pero falta la key), action (dorado,
  // conectar). Honestidad: nunca "Conectado" sin key real — eso lo decide
  // el caller con la lógica de badges.
  const tone = badgeTone;
  const badgeStyles =
    tone === "success"
      ? { background: `${J.green}1f`, color: J.green }
      : tone === "attention"
        ? { background: `${J.orange}1f`, color: J.orange }
        : { background: `${J.gold}1f`, color: J.gold };
  const borderColor =
    tone === "success" ? `${J.green}55` : tone === "attention" ? `${J.orange}55` : "var(--line)";
  const accent = tone === "success" ? "var(--ok)" : tone === "attention" ? J.orange : "var(--gold)";
  const bg =
    tone === "success"
      ? `linear-gradient(120deg, ${J.green}0a, transparent 55%), var(--hud-panel)`
      : tone === "attention"
        ? `linear-gradient(120deg, ${J.orange}0a, transparent 55%), var(--hud-panel)`
        : "var(--hud-panel)";
  const shadow =
    tone === "success"
      ? `0 8px 24px -16px ${J.green}90`
      : tone === "attention"
        ? `0 8px 24px -16px ${J.orange}90`
        : undefined;
  return (
    <div
      className="j-card-corner relative overflow-hidden rounded-[10px] border p-5 backdrop-blur-[3px] transition-all"
      style={{ borderColor, background: bg, boxShadow: shadow }}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ background: accent }}
      />
      <div className="flex items-start gap-4">
        <div className="shrink-0">
          {iconUrl ? (
            <img
              src={iconUrl}
              alt=""
              width={40}
              height={40}
              className="rounded-lg object-contain"
              style={{ background: "rgba(255,255,255,0.05)", padding: 6 }}
            />
          ) : (
            <div
              className="grid h-10 w-10 place-items-center rounded-lg font-mono font-bold"
              style={{
                background: "rgba(255,255,255,0.05)",
                color: iconColor ?? "var(--muted-foreground)",
                fontSize: 16,
              }}
            >
              {iconText}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-semibold tracking-tight">{name}</span>
            <span
              className="rounded px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider"
              style={badgeStyles}
            >
              {badgeLabel}
            </span>
          </div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{blurb}</p>
          {statusLine && (
            <p
              className="mt-1 truncate font-mono text-[10.5px] text-muted-foreground/80"
              title={statusLine}
            >
              {statusLine}
            </p>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}

// ---------- Fase 4: API keys ----------

interface ApiKeySpec {
  name: string;
  iconUrl?: string;
  iconText?: string;
  iconColor?: string;
  unlocks: string;
  url?: string;
}

const API_KEY_SPECS: ApiKeySpec[] = [
  {
    name: "OPENROUTER_API_KEY",
    iconUrl: openrouterLogo,
    unlocks: "Balance PAYG en vivo + ritmo de consumo por llamada.",
    url: "https://openrouter.ai/keys",
  },
  {
    name: "ANTHROPIC_API_KEY",
    iconUrl: claudeLogo,
    unlocks: "Detección de tier del plan más allá de la señal OAuth.",
    url: "https://console.anthropic.com/settings/keys",
  },
  {
    name: "OPENAI_API_KEY",
    iconUrl: openaiLogo,
    unlocks: "Uso de GPT-5 / Codex cuando no estás en Plus.",
    url: "https://platform.openai.com/api-keys",
  },
  {
    name: "KIE_API_KEY",
    iconText: "K",
    iconColor: J.violet,
    unlocks: "Generación de imágenes para las cards del Sueño. Opcional.",
    url: "https://kie.ai/api-keys",
  },
];

// Fila de API key: logo a la izquierda, nombre mono + "qué desbloquea"
// arriba del input. Sin checkboxes de skip — campo vacío = saltar.
function ApiKeyRow({
  name,
  iconUrl,
  iconText,
  iconColor,
  unlocks,
  url,
  value,
  alreadyInEnv,
  onChange,
}: {
  name: string;
  iconUrl?: string;
  iconText?: string;
  iconColor?: string;
  unlocks: string;
  url?: string;
  value: string;
  alreadyInEnv: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <div
      className="j-card-corner relative overflow-hidden rounded-[10px] border p-4 backdrop-blur-[3px]"
      style={{ borderColor: "var(--line)", background: "var(--hud-panel)" }}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ background: alreadyInEnv ? "var(--ok)" : "var(--gold)" }}
      />
      <div className="flex items-start gap-4">
        {/* Logo */}
        <div className="shrink-0">
          {iconUrl ? (
            <img
              src={iconUrl}
              alt=""
              width={40}
              height={40}
              className="rounded-lg object-contain"
              style={{ background: "rgba(255,255,255,0.05)", padding: 6 }}
            />
          ) : (
            <div
              className="grid h-10 w-10 place-items-center rounded-lg font-mono font-bold"
              style={{
                background: "rgba(255,255,255,0.05)",
                color: iconColor ?? "var(--muted-foreground)",
                fontSize: 16,
              }}
            >
              {iconText}
            </div>
          )}
        </div>

        {/* Cuerpo */}
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[12.5px] text-foreground/90">{name}</span>
              {alreadyInEnv && (
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-wider"
                  style={{ background: `${J.green}1f`, color: J.green }}
                >
                  Ya configurada
                </span>
              )}
            </div>
            {url && !alreadyInEnv && (
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-gold"
              >
                Obtener clave <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
          <div className="mb-3 text-[12px] leading-relaxed text-muted-foreground">{unlocks}</div>

          {alreadyInEnv ? (
            <div
              className="flex items-center gap-2 rounded border px-3 py-2 font-mono text-[11px] text-muted-foreground"
              style={{ background: "rgba(5,5,5,0.35)", borderColor: `${J.green}30` }}
            >
              <Check className="h-3 w-3 shrink-0" style={{ color: J.green }} />
              <span>detectada en tu shell — déjala vacía</span>
            </div>
          ) : (
            <RevealInput
              value={value}
              onChange={onChange}
              placeholder="pega tu clave (o déjalo vacío para saltar)"
            />
          )}
        </div>
      </div>
    </div>
  );
}

// El wizard corre en el browser y NO escribe archivos — el usuario copia
// este bloque a .env.local a mano para que el escaneo local lea las keys.
function buildEnvLocalContent(config: ConfigShape): string {
  const lines: string[] = [];
  const env = config.envKeys ?? {};
  for (const [k, v] of Object.entries(env)) {
    const trimmed = (v ?? "").trim();
    if (trimmed) lines.push(`${k}=${trimmed}`);
  }
  const obsidianPath = config.memory?.primaryPath?.trim();
  if (obsidianPath) lines.push(`MOTOR_AGENTICO_OBSIDIAN_PATH=${obsidianPath}`);
  return lines.length === 0 ? "" : lines.join("\n") + "\n";
}

function StepApiKeys({
  config,
  updateConfig,
}: {
  config: ConfigShape;
  updateConfig: (patch: (prev: ConfigShape) => { next: ConfigShape; flashed: string[] }) => void;
}) {
  const envKeys = config.envKeys ?? {};
  const envPresent = DETECTION?.envKeysPresent ?? [];
  const [envCopied, setEnvCopied] = useState(false);

  const setEnvKey = (name: string, value: string) => {
    updateConfig((prev) => {
      const cur = prev.envKeys ?? {};
      return {
        next: { ...prev, envKeys: { ...cur, [name]: value } },
        flashed: [`envKeys.${name}`],
      };
    });
  };

  const envLocalContent = buildEnvLocalContent(config);
  const copyEnvLocal = () => {
    navigator.clipboard?.writeText(envLocalContent).then(
      () => {
        setEnvCopied(true);
        setTimeout(() => setEnvCopied(false), 2000);
      },
      () => {},
    );
  };

  return (
    <div>
      <Eyebrow>Claves API</Eyebrow>
      <H1>Mide tu uso en vivo.</H1>
      <Sub>
        Estas claves le permiten a Motor leer balance en vivo, conteo de vectores y gasto por
        llamada directo de tus cuentas. Deja cualquier campo en blanco para saltarlo.
      </Sub>

      <div className="space-y-3">
        {API_KEY_SPECS.map((spec) => (
          <ApiKeyRow
            key={spec.name}
            name={spec.name}
            iconUrl={spec.iconUrl}
            iconText={spec.iconText}
            iconColor={spec.iconColor}
            unlocks={spec.unlocks}
            url={spec.url}
            value={envKeys[spec.name] ?? ""}
            alreadyInEnv={envPresent.includes(spec.name)}
            onChange={(v) => setEnvKey(spec.name, v)}
          />
        ))}
      </div>

      {envLocalContent && (
        <div className="mt-7">
          <p className="mb-2 text-[11px] leading-relaxed text-muted-foreground">
            Pega esto en{" "}
            <span className="font-mono text-foreground/75">motor-agentico/.env.local</span> para que
            el escaneo lea tus llaves:
          </p>
          <div className="relative">
            <pre
              className="overflow-x-auto rounded-[7px] border px-3 py-2.5 pr-24 font-mono text-[11px] leading-relaxed text-gold-hi"
              style={{ background: "rgba(245,179,1,0.06)", borderColor: "var(--line)" }}
            >
              {envLocalContent}
            </pre>
            <button
              type="button"
              onClick={copyEnvLocal}
              className="absolute top-2 right-2 inline-flex items-center gap-1 rounded border px-2 py-1 font-mono text-[9.5px] uppercase tracking-wider text-muted-foreground transition-colors hover:border-gold hover:text-foreground"
              style={{ background: "rgba(5,5,5,0.6)", borderColor: "var(--line)" }}
            >
              {envCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {envCopied ? "Copiado" : "Copiar"}
            </button>
          </div>
        </div>
      )}

      <p className="mt-7 flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
        <Lightbulb className="mt-0.5 h-3 w-3 shrink-0 opacity-70" />
        <span>
          Nunca validamos llaves aquí y nunca salen de esta máquina.
          {envLocalContent ? (
            <> El wizard no escribe archivos: copia el bloque de arriba a tu .env.local a mano.</>
          ) : (
            <> Pega una llave y te mostramos el bloque listo para tu .env.local.</>
          )}
        </span>
      </p>
    </div>
  );
}

// ---------- Fase 5: Valor de tu tiempo ----------

const RATE_PRESETS = [
  { rate: 20, label: "Estudiante" },
  { rate: 60, label: "Freelancer" },
  { rate: 150, label: "Senior IC" },
  { rate: 250, label: "Fundador" },
  { rate: 1500, label: "Ejecutivo" },
];

// Promedio de días hábiles al mes (52 semanas × 5 días ÷ 12 meses ≈ 21.7) —
// la base de la conversión sueldo fijo → tarifa por hora.
const WORKDAYS_PER_MONTH = 21.7;

function StepValue({
  config,
  updateConfig,
}: {
  config: ConfigShape;
  updateConfig: (patch: (prev: ConfigShape) => { next: ConfigShape; flashed: string[] }) => void;
}) {
  const rate = config.valuation?.hourlyRateUsd ?? 150;
  // Draft local del input manual: mientras el usuario tipea guardamos el
  // texto crudo y NO tocamos el valor real; el clamp corre solo al commit
  // (blur/Enter). Clampar por keystroke corrompía el tipeo — escribir "500"
  // terminaba en $1500. El slider y los presets siguen escribiendo directo.
  const [rateDraft, setRateDraft] = useState<string | null>(null);
  const setRate = (n: number) => {
    setRateDraft(null);
    updateConfig((prev: ConfigShape) => ({
      next: { ...prev, valuation: { hourlyRateUsd: n } },
      flashed: ["valuation.hourlyRateUsd"],
    }));
  };
  const commitRateDraft = () => {
    if (rateDraft === null) return;
    const parsed = parseInt(rateDraft, 10);
    if (Number.isFinite(parsed)) {
      setRate(Math.max(20, Math.min(1500, parsed)));
    } else {
      // Draft vacío/ilegible: se descarta y el input vuelve al valor real.
      setRateDraft(null);
    }
  };

  // Modo "Sueldo fijo": sueldo mensual + horas por día → tarifa/hora
  // calculada sola. El toggle es UI LOCAL — el blob solo persiste el MISMO
  // config.valuation.hourlyRateUsd de siempre (redondeado), cero cambios de
  // contrato. Sin sueldo tipeado no se escribe nada (cero números
  // inventados: el cálculo solo existe cuando el usuario da sus datos).
  const [valueMode, setValueMode] = useState<"hourly" | "salary">("hourly");
  const [salaryDraft, setSalaryDraft] = useState("");
  const [hoursDraft, setHoursDraft] = useState("8");

  const deriveSalaryRate = (salaryStr: string, hoursStr: string): number | null => {
    const salary = parseFloat(salaryStr);
    const hours = parseFloat(hoursStr);
    if (!Number.isFinite(salary) || salary <= 0) return null;
    if (!Number.isFinite(hours) || hours <= 0) return null;
    return Math.max(1, Math.round(salary / (hours * WORKDAYS_PER_MONTH)));
  };
  const commitSalary = (salaryStr: string, hoursStr: string) => {
    const derived = deriveSalaryRate(salaryStr, hoursStr);
    if (derived !== null) setRate(derived);
  };
  const derivedRate = deriveSalaryRate(salaryDraft, hoursDraft);

  // Hipótesis explícita "si ahorras 10h/mes" — NO es un dato del usuario:
  // es el valor condicional de su hora. El ahorro real se mide por uso de
  // skill. (La proyección "47h a 30 días" era relleno y fue ELIMINADA —
  // no reintroducir números fabricados.)
  const hoursSavedMonthly = 10;
  const monthlyDollars = Math.round(rate * hoursSavedMonthly);

  return (
    <div className="max-w-2xl">
      <Eyebrow>Valor de tu tiempo</Eyebrow>
      <H1>¿Cuánto vale tu tiempo?</H1>
      <Sub>
        Elige cuánto vale una hora de tu tiempo. Multiplicamos esto por el tiempo ahorrado por uso
        de skill para mantener los números de ROI del dashboard honestos.
      </Sub>

      {/* Toggle de modo — UI local, el blob solo guarda hourlyRateUsd */}
      <div
        className="mb-6 inline-flex rounded-lg border p-0.5"
        style={{ borderColor: "var(--line)", background: "rgba(5,5,5,0.4)" }}
        role="group"
        aria-label="Cómo calcular tu tarifa"
      >
        {(["hourly", "salary"] as const).map((m) => {
          const active = valueMode === m;
          return (
            <button
              key={m}
              type="button"
              onClick={() => setValueMode(m)}
              aria-pressed={active}
              className={`rounded-md px-4 py-1.5 font-mono text-[10.5px] font-semibold tracking-[0.14em] uppercase transition-all ${
                active ? "" : "text-muted-foreground hover:text-foreground/80"
              }`}
              style={active ? { background: "var(--gold)", color: INK } : undefined}
            >
              {m === "hourly" ? "Por hora" : "Sueldo fijo"}
            </button>
          );
        })}
      </div>

      {valueMode === "salary" ? (
        <div className="mb-6 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block font-mono text-[9.5px] uppercase tracking-[0.18em] text-muted-foreground">
                Sueldo mensual (USD)
              </span>
              <input
                type="number"
                min={1}
                inputMode="decimal"
                value={salaryDraft}
                onChange={(e) => {
                  setSalaryDraft(e.target.value);
                  commitSalary(e.target.value, hoursDraft);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    // stopPropagation ANTES del blur — mismo guard que el
                    // input de tarifa: sin esto, Enter comete Y avanza fase.
                    e.stopPropagation();
                    e.currentTarget.blur();
                  }
                }}
                placeholder="3000"
                className="focus-orange w-full rounded-[10px] border px-4 py-3 text-base tabular-nums transition-colors placeholder:text-muted-foreground/55"
                style={{
                  background: "rgba(5,5,5,0.5)",
                  borderColor: "var(--line)",
                  caretColor: "var(--gold)",
                }}
                aria-label="Sueldo mensual en dólares"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block font-mono text-[9.5px] uppercase tracking-[0.18em] text-muted-foreground">
                Horas por día
              </span>
              <input
                type="number"
                min={1}
                max={24}
                inputMode="decimal"
                value={hoursDraft}
                onChange={(e) => {
                  setHoursDraft(e.target.value);
                  commitSalary(salaryDraft, e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.stopPropagation();
                    e.currentTarget.blur();
                  }
                }}
                placeholder="8"
                className="focus-orange w-full rounded-[10px] border px-4 py-3 text-base tabular-nums transition-colors placeholder:text-muted-foreground/55"
                style={{
                  background: "rgba(5,5,5,0.5)",
                  borderColor: "var(--line)",
                  caretColor: "var(--gold)",
                }}
                aria-label="Horas de trabajo por día"
              />
            </label>
          </div>

          {/* Tarifa equivalente — grande, con la fórmula a la vista */}
          <div
            className="j-card-corner relative overflow-hidden rounded-[10px] border p-5"
            style={{
              borderColor: "color-mix(in oklab, var(--gold) 40%, transparent)",
              background: `linear-gradient(120deg, ${J.gold}10, transparent 60%), var(--hud-panel)`,
            }}
          >
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 w-[3px]"
              style={{ background: "var(--gold)" }}
            />
            {derivedRate !== null ? (
              <>
                <div className="mb-1 font-mono text-[9.5px] uppercase tracking-[0.22em] text-muted-foreground/80">
                  Tu tarifa equivalente
                </div>
                <div
                  className="font-display text-3xl font-bold tracking-tight tabular-nums md:text-4xl"
                  style={{ color: J.gold, textShadow: `0 0 24px ${J.gold}55` }}
                >
                  ≈ ${derivedRate.toLocaleString("es")}
                  <span className="font-sans text-base font-normal text-muted-foreground">
                    /hora
                  </span>
                </div>
              </>
            ) : (
              <div className="text-[13px] leading-relaxed text-muted-foreground">
                Escribe tu sueldo mensual y calculamos tu tarifa por hora.
              </div>
            )}
            <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
              Fórmula: sueldo ÷ (horas por día × 21.7 días hábiles promedio al mes). Guardamos la
              tarifa redondeada como el valor de tu hora.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-2.5 md:grid-cols-5">
            {RATE_PRESETS.map((p) => {
              const active = rate === p.rate;
              return (
                <button
                  key={p.rate}
                  onClick={() => setRate(p.rate)}
                  className="rounded-[10px] border p-4 text-left transition-all hover:border-gold"
                  style={
                    active
                      ? {
                          borderColor: "color-mix(in oklab, var(--gold) 60%, transparent)",
                          background: `linear-gradient(120deg, ${J.gold}12, transparent 60%), var(--hud-panel)`,
                          boxShadow: `0 0 0 1px ${J.gold}33, 0 8px 24px -10px ${J.gold}66`,
                        }
                      : { borderColor: "var(--line)", background: "rgba(255,255,255,0.015)" }
                  }
                >
                  <div className="font-display text-xl font-bold tracking-tight tabular-nums">
                    <span style={active ? { color: J.gold } : undefined}>${p.rate}</span>
                    <span className="font-sans text-sm font-normal text-muted-foreground">/h</span>
                  </div>
                  <div className="mt-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    {p.label}
                  </div>
                </button>
              );
            })}
          </div>

          <div
            className="mb-6 rounded-[10px] border p-5"
            style={{ borderColor: "var(--line)", background: "var(--hud-panel)" }}
          >
            <div className="flex flex-wrap items-center gap-4">
              <input
                type="range"
                min={20}
                max={1500}
                step={5}
                value={rate}
                onChange={(e) => setRate(parseInt(e.target.value))}
                className="flex-1"
                style={{ accentColor: J.gold }}
                aria-label="Tarifa por hora"
              />
              <div
                className="flex items-center gap-1 rounded-lg border px-2.5 py-1.5"
                style={{
                  background: "rgba(5,5,5,0.5)",
                  borderColor: "color-mix(in oklab, var(--gold) 40%, transparent)",
                }}
              >
                <span className="text-sm text-muted-foreground">$</span>
                <input
                  type="number"
                  min={20}
                  max={1500}
                  step={5}
                  value={rateDraft ?? String(rate)}
                  onChange={(e) => setRateDraft(e.target.value)}
                  onBlur={commitRateDraft}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      // stopPropagation ANTES del blur: el blur es síncrono y el
                      // listener global de Enter (que avanza de fase) chequea
                      // document.activeElement — sin esto, Enter en este input
                      // comete la tarifa Y salta a la fase siguiente.
                      e.stopPropagation();
                      e.currentTarget.blur();
                    }
                  }}
                  className="focus-orange w-20 rounded border-0 bg-transparent px-1.5 py-0.5 text-right text-base font-semibold tabular-nums"
                  style={{ color: J.gold }}
                  aria-label="Tarifa por hora en dólares"
                />
                <span className="text-sm text-muted-foreground">/h</span>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Hipótesis del valor del tiempo — framing condicional explícito. */}
      <div
        className="j-card-corner relative mb-3 overflow-hidden rounded-[10px] border p-5"
        style={{
          borderColor: "color-mix(in oklab, var(--gold) 40%, transparent)",
          background: `linear-gradient(120deg, ${J.gold}10, transparent 60%), var(--hud-panel)`,
        }}
      >
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 w-[3px]"
          style={{ background: "var(--gold)" }}
        />
        <div className="mb-2 font-mono text-[9.5px] uppercase tracking-[0.22em] text-muted-foreground/80">
          Si ahorras 10 horas al mes
        </div>
        <div className="text-base leading-relaxed text-foreground/90 md:text-lg">
          A <span className="font-semibold tabular-nums">${rate}/h</span>, eso vale{" "}
          <span
            className="font-display text-2xl font-bold tracking-tight tabular-nums md:text-3xl"
            style={{ color: J.gold, textShadow: `0 0 24px ${J.gold}55` }}
          >
            ${monthlyDollars.toLocaleString("es")}
          </span>{" "}
          <span className="text-muted-foreground">al mes.</span>
        </div>
      </div>

      <p className="text-[11.5px] leading-relaxed text-muted-foreground">
        Es una hipótesis para mostrarte el valor de tu hora — tu ahorro real se mide por uso de
        skill y lo puedes reajustar cuando quieras desde el panel de Skills.
      </p>
    </div>
  );
}

// ---------- Fase 6: Cadencia del Sueño ----------

// Presets de horario del Sueño + card "Personalizar" con hora libre. El
// contrato de escritura NO cambia: config.dream.schedule.time siempre en
// formato HH:MM (el <input type="time"> emite exactamente eso) y tz "auto".
const DREAM_TIME_PRESETS = [
  { id: "am" as const, label: "8:00 AM", sub: "Mañana", time: "08:00", Icon: Sun },
  { id: "pm" as const, label: "8:00 PM", sub: "Noche", time: "20:00", Icon: Moon },
];

function StepDream({
  config,
  updateConfig,
}: {
  config: ConfigShape;
  updateConfig: (patch: (prev: ConfigShape) => { next: ConfigShape; flashed: string[] }) => void;
}) {
  const dream = config.dream ?? {
    enabled: true,
    schedule: { frequency: "daily" as const, time: "07:00", tz: "auto" },
    webSearch: false,
    heroImage: false,
    imageApiKey: "",
  };

  const set = (patch: Partial<NonNullable<ConfigShape["dream"]>>, flashed: string[]) => {
    updateConfig((prev: ConfigShape) => {
      const nextDream = { ...dream, ...patch } as NonNullable<ConfigShape["dream"]>;
      return { next: { ...prev, dream: nextDream }, flashed };
    });
  };

  const setFrequency = (f: "daily" | "weekly") =>
    set({ schedule: { ...dream.schedule, frequency: f, tz: "auto" } }, ["dream.schedule"]);

  const setTime = (time: string) =>
    set({ schedule: { ...dream.schedule, time, tz: "auto" } }, ["dream.schedule"]);

  // "Personalizar" queda activa cuando el usuario la eligió a mano O cuando
  // la hora guardada no coincide con ningún preset (ej. el default 07:00 o
  // una hora libre de una corrida anterior) — honestidad: nunca marcamos un
  // preset que no es la hora real.
  const [customSelected, setCustomSelected] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const presetMatch = DREAM_TIME_PRESETS.find((p) => p.time === dream.schedule.time) ?? null;
  const customActive = customSelected || !presetMatch;

  const timeCardStyle = (active: boolean): React.CSSProperties =>
    active
      ? {
          borderColor: "color-mix(in oklab, var(--gold) 60%, transparent)",
          background: `linear-gradient(120deg, ${J.gold}12, transparent 60%), var(--hud-panel)`,
          boxShadow: `0 0 0 1px ${J.gold}33, 0 8px 24px -10px ${J.gold}66`,
        }
      : { borderColor: "var(--line)", background: "rgba(255,255,255,0.015)" };

  return (
    <div className="max-w-3xl">
      {/* Header de la fase con la imagen HUD del Sueño de fondo. La capa de
          la imagen vive en un wrapper clippeado propio para que el popover
          del "?" pueda desbordar el header sin cortarse. */}
      <div className="relative mb-8">
        <div
          aria-hidden
          className="absolute inset-0 overflow-hidden rounded-[12px] border"
          style={{
            borderColor: "color-mix(in oklab, var(--gold) 25%, transparent)",
            boxShadow: "0 24px 64px -20px rgba(0,0,0,0.6), inset 0 1px 0 rgba(245,179,1,0.08)",
          }}
        >
          <img src={setupDreamHud} alt="" className="absolute inset-0 h-full w-full object-cover" />
          {/* Overlay de legibilidad: oscurece de izquierda (texto) a derecha */}
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(100deg, rgba(5,5,5,0.93) 0%, rgba(5,5,5,0.82) 45%, rgba(5,5,5,0.42) 100%)",
            }}
          />
          <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/75 to-transparent" />
          <StageCorners className="m-2" />
        </div>
        <div className="relative px-5 pt-7 pb-1 md:px-7 md:pt-8 md:pb-2">
          <Eyebrow>Cadencia del Sueño</Eyebrow>
          <div className="flex items-start gap-3">
            <H1>¿Cuándo soñamos?</H1>
            {/* "?" con popover — qué es el Sueño, en 2 frases */}
            <div className="relative mt-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowHelp((v) => !v)}
                aria-expanded={showHelp}
                aria-label="¿Qué es el Sueño?"
                className="grid h-7 w-7 place-items-center rounded-full border transition-colors hover:bg-white/5"
                style={{
                  borderColor: "color-mix(in oklab, var(--gold) 45%, transparent)",
                  color: "var(--gold)",
                }}
              >
                <HelpCircle className="h-4 w-4" />
              </button>
              {showHelp && (
                <div
                  role="note"
                  className="animate-in fade-in zoom-in-95 absolute top-full right-0 z-20 mt-2 w-72 max-w-[78vw] rounded-[10px] border p-4 text-left shadow-2xl"
                  style={{
                    background: "#0a0803",
                    borderColor: "color-mix(in oklab, var(--gold) 35%, transparent)",
                  }}
                >
                  <p className="text-[12px] leading-relaxed text-foreground/85">
                    El Sueño es el análisis nocturno de tu Motor: mientras descansas, lee tus
                    últimas 24 horas de actividad con IA y te deja prescripciones accionables para
                    la mañana. Corre solo y 100% local — nada sale de tu máquina.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowHelp(false)}
                    className="mt-2.5 font-mono text-[9.5px] uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Entendido
                  </button>
                </div>
              )}
            </div>
          </div>
          <Sub>
            Cada noche mientras duermes, el Sueño lee tus últimas 24 horas de actividad con Claude,
            Codex, Pinecone y Obsidian — encuentra patrones, detecta drift, y escribe 4 recetas que
            ejecutas como one-liners en la mañana. Elige cuándo corre.
          </Sub>
        </div>
      </div>

      <DreamBuckets />

      {/* Toggle segmentado de frecuencia */}
      <div className="mb-4 flex items-center gap-3">
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          Frecuencia
        </span>
        <div
          className="inline-flex rounded-lg border p-0.5"
          style={{ borderColor: "var(--line)", background: "rgba(5,5,5,0.4)" }}
        >
          {(["daily", "weekly"] as const).map((f) => {
            const active = dream.schedule.frequency === f;
            return (
              <button
                key={f}
                onClick={() => setFrequency(f)}
                className={`rounded-md px-4 py-1.5 text-[12px] font-semibold transition-all ${
                  active ? "" : "text-muted-foreground hover:text-foreground/80"
                }`}
                style={active ? { background: "var(--gold)", color: INK } : undefined}
              >
                {f === "daily" ? "Diaria" : "Semanal"}
              </button>
            );
          })}
        </div>
      </div>

      {/* Cards de horario: 2 presets + "Personalizar" con hora libre */}
      <SectionLabel>Horario</SectionLabel>
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {DREAM_TIME_PRESETS.map((p) => {
          const active = !customActive && presetMatch?.id === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setCustomSelected(false);
                setTime(p.time);
              }}
              className="j-card-corner relative rounded-[10px] border p-4 text-left transition-all hover:border-gold"
              style={timeCardStyle(active)}
            >
              {active && (
                <div
                  className="absolute top-3 right-3 grid h-5 w-5 place-items-center rounded-full"
                  style={{ background: "var(--gold)", boxShadow: `0 4px 14px -4px ${J.gold}` }}
                >
                  <Check className="h-3 w-3" strokeWidth={3.5} style={{ color: INK }} />
                </div>
              )}
              <p.Icon
                className="mb-2.5 h-4 w-4"
                style={{ color: active ? J.gold : "var(--muted-foreground)" }}
              />
              <div className="font-display text-lg font-bold tracking-tight tabular-nums">
                <span style={active ? { color: J.gold } : undefined}>{p.label}</span>
              </div>
              <div className="mt-1 font-mono text-[9.5px] uppercase tracking-wider text-muted-foreground">
                {p.sub}
              </div>
            </button>
          );
        })}

        {/* Personalizar — input HH:MM libre (mismo formato del contrato) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setCustomSelected(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setCustomSelected(true);
            }
          }}
          aria-pressed={customActive}
          className="j-card-corner relative cursor-pointer rounded-[10px] border p-4 text-left transition-all select-none hover:border-gold"
          style={timeCardStyle(customActive)}
        >
          {customActive && (
            <div
              className="absolute top-3 right-3 grid h-5 w-5 place-items-center rounded-full"
              style={{ background: "var(--gold)", boxShadow: `0 4px 14px -4px ${J.gold}` }}
            >
              <Check className="h-3 w-3" strokeWidth={3.5} style={{ color: INK }} />
            </div>
          )}
          <Clock
            className="mb-2.5 h-4 w-4"
            style={{ color: customActive ? J.gold : "var(--muted-foreground)" }}
          />
          <div className="font-display text-lg font-bold tracking-tight">
            <span style={customActive ? { color: J.gold } : undefined}>Personalizar</span>
          </div>
          {customActive ? (
            <input
              type="time"
              value={dream.schedule.time}
              onChange={(e) => {
                // Algunos browsers emiten "" mientras la hora está a medio
                // tipear — conservamos la última hora válida (HH:MM).
                if (e.target.value) setTime(e.target.value);
              }}
              onClick={(e) => e.stopPropagation()}
              className="focus-orange mt-2 w-full rounded-[7px] border px-2.5 py-1.5 font-mono text-sm tabular-nums transition-colors"
              style={{
                background: "rgba(5,5,5,0.5)",
                borderColor: "color-mix(in oklab, var(--gold) 40%, transparent)",
                caretColor: "var(--gold)",
                colorScheme: "dark",
              }}
              aria-label="Hora personalizada del Sueño"
            />
          ) : (
            <div className="mt-1 font-mono text-[9.5px] uppercase tracking-wider text-muted-foreground">
              Elige tu hora
            </div>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <ToggleRow
          checked={dream.webSearch}
          onChange={(v) => set({ webSearch: v }, ["dream.webSearch"])}
          label="Permitir búsqueda web durante el Sueño"
          hint="Trae contexto fresco sobre temas en los que estás trabajando."
        />
        <ToggleRow
          checked={dream.heroImage}
          onChange={(v) => set({ heroImage: v }, ["dream.heroImage"])}
          label="Generar una imagen hero nueva cada Sueño"
          hint={
            dream.heroImage
              ? "~$0.04 por corrida · requiere OpenAI API key"
              : "Apagado — usamos las imágenes por defecto."
          }
        />

        {dream.heroImage && (
          <div
            className="animate-in fade-in slide-in-from-top-1 space-y-2 rounded-[10px] border p-4"
            style={{
              borderColor: "color-mix(in oklab, var(--gold) 40%, transparent)",
              background: "var(--hud-panel)",
            }}
          >
            <label className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-wider text-muted-foreground">
              <KeyRound className="h-3 w-3" /> OpenAI API key
            </label>
            <input
              type="password"
              value={dream.imageApiKey ?? ""}
              onChange={(e) => set({ imageApiKey: e.target.value }, ["dream.imageApiKey"])}
              placeholder="sk-..."
              className="focus-orange w-full rounded border px-3 py-2 font-mono text-xs transition-colors"
              style={{
                background: "rgba(5,5,5,0.5)",
                borderColor: "var(--line)",
                caretColor: "var(--gold)",
              }}
            />
            <a
              href="https://platform.openai.com/api-keys"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-gold"
            >
              Obtener una clave desde platform.openai.com <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- Dream Buckets ----------
//
// Contenido ESTÁTICO explicativo de las 8 dimensiones. Los "ejemplos" son
// copy ilustrativo dentro de una caja rotulada "Ejemplo" — NO datos reales
// del usuario ni se presentan como tales.

const DREAM_BUCKETS: {
  title: string;
  blurb: string;
  example: string;
  detail: string;
  Icon: typeof Sparkles;
  color: string;
}[] = [
  {
    title: "Análisis de conversaciones",
    blurb: "Temas y tareas que repites sin haber hecho una skill todavía.",
    detail:
      "Lee tus últimos 7 días de mensajes, los embebe, agrupa por intención. Marca cualquier tarea que hiciste manualmente 3 o más veces para sugerirte convertirla en skill.",
    example: "Debuggeaste Vite SSR 6× esta semana — ¿hacemos skill?",
    Icon: MessagesSquare,
    color: J.gold,
  },
  {
    title: "Inteligencia de costos",
    blurb: "Mal uso de modelos, cache hits bajos, tokens desperdiciados.",
    detail:
      "Inspecciona cada llamada al modelo, busca uso de Opus para trabajo simple, cache hits bajos, contextos sobredimensionados. Recomienda el modelo más barato cuando la calidad no se compromete.",
    example: "Sonnet corriendo prompts que Haiku puede — ahorra ~$38/mes.",
    Icon: Coins,
    color: J.orange,
  },
  {
    title: "Rendimiento de skills",
    blurb: "Skills muertas, dormidas, o listas para upgrade.",
    detail:
      "Registra última fecha de uso, conteo de invocaciones, tokens promedio y tasa de errores de cada skill. Detecta skills muertas para archivar, dormidas para revivir, y cadenas frecuentes que conviene componer.",
    example: "'pdf-extract' sin usar 41 días — ¿archivar o mejorar?",
    Icon: Zap,
    color: J.blue,
  },
  {
    title: "Salud de memoria",
    blurb: "Notas obsoletas, conflictos, datos faltantes, drift en el tiempo.",
    detail:
      "Recorre cada archivo de memoria, chequea frescura contra sesiones actuales, busca contradicciones cross-file, y marca temas que discutes seguido pero nunca guardaste.",
    example: "Dos memorias no se ponen de acuerdo sobre tu deploy target.",
    Icon: Brain,
    color: J.pink,
  },
  {
    title: "Higiene de sesión",
    blurb: "Context rot, editar sin leer, sesiones que se hacen eternas.",
    detail:
      "Vigila longitud de sesión, densidad de mensajes, orden de tool-calls. Captura los patrones que erosionan calidad — sesiones de más de 120K tokens, edits antes de reads, compactaciones que olvidaste.",
    example: "3 sesiones editaron archivos antes de leerlos.",
    Icon: Activity,
    color: J.goldHi,
  },
  {
    title: "Patrones de workflow",
    blurb: "Secuencias manuales que repites — listas para automatizar.",
    detail:
      "Detecta comandos siempre-juntos, secuencias repetidas de tools, y rutinas matutinas. Te sugiere cuándo dos skills deberían encadenarse o cuándo un workflow merece su propia tecla.",
    example: "Lint → test → commit hecho a mano 11× esta semana.",
    Icon: Workflow,
    color: J.cream,
  },
  {
    title: "Oportunidades externas",
    blurb: "Nuevas tools, skills o modelos que vale la pena adoptar.",
    detail:
      "Opcional: escanea skills de comunidad, nuevos releases de modelos, y MCP servers relevantes a tus temas. Apagado por defecto — encendido para recomendaciones proactivas desde fuera de tu stack.",
    example: "GPT-5.1-mini salió — 3× más barato para tu routing.",
    Icon: Telescope,
    color: J.violet,
  },
  {
    title: "Resultados de negocio",
    blurb: "ROI real por skill y falsos positivos de ahorro.",
    detail:
      "Compara tiempo-ahorrado estimado contra si el output de la skill se usó realmente. Detecta skills que dicen ROI pero producen trabajo que ignoras — drenaje silencioso.",
    example: "'invoice-parser' ahorró 6.2 hrs · ~$930 esta semana.",
    Icon: TrendingUp,
    color: J.green,
  },
];

function DreamBuckets() {
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const open = openIdx !== null ? DREAM_BUCKETS[openIdx] : null;

  return (
    <div
      className="mb-8 overflow-hidden rounded-[12px] border"
      style={{ borderColor: "var(--line)", background: "var(--hud-panel)" }}
    >
      <div className="grid grid-cols-1 md:grid-cols-[42%_1fr]">
        {/* Visual */}
        <div className="relative aspect-[4/3] overflow-hidden md:aspect-auto md:min-h-[360px]">
          <img src={dreamCosmos} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-tr from-black/70 via-black/20 to-transparent" />
          <div className="absolute inset-0 hidden bg-gradient-to-r from-transparent to-black/60 md:block" />
          {/* Wash dorado Imperio (el violeta/naranja del v1 quedó fuera) */}
          <div
            className="pointer-events-none absolute inset-0 opacity-60 mix-blend-screen"
            style={{
              background:
                "radial-gradient(ellipse at 30% 70%, rgba(245,179,1,0.30) 0%, transparent 55%), radial-gradient(ellipse at 80% 20%, rgba(255,212,0,0.16) 0%, transparent 55%)",
            }}
          />
          <div className="absolute top-4 left-4 flex items-center gap-2">
            <div
              className="grid h-8 w-8 place-items-center rounded-full backdrop-blur-md"
              style={{
                background: "rgba(255,255,255,0.08)",
                boxShadow: `0 0 24px -4px ${J.gold}, inset 0 0 0 1px rgba(255,255,255,0.18)`,
              }}
            >
              <Moon className="h-4 w-4" style={{ color: J.gold }} />
            </div>
            <span className="font-mono text-[9.5px] uppercase tracking-[0.22em] text-white/75">
              El Sueño
            </span>
          </div>
        </div>

        {/* Texto + chips de dimensiones */}
        <div className="flex flex-col justify-center p-6 md:p-7">
          <h3 className="mb-2 text-xl leading-tight font-semibold tracking-tight md:text-2xl">
            8 dimensiones de inteligencia del Sueño.
          </h3>
          <p className="mb-5 max-w-md text-sm leading-relaxed text-muted-foreground">
            Mientras duermes, el Sueño lee tu stack y resalta lo que merece atención. Haz clic en
            cualquier dimensión para ver cómo funciona.
          </p>

          <div className="grid grid-cols-2 gap-1.5">
            {DREAM_BUCKETS.map(({ title, Icon, color }, idx) => {
              const active = openIdx === idx;
              return (
                <button
                  key={title}
                  type="button"
                  onClick={() => setOpenIdx(active ? null : idx)}
                  className="group flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-all hover:border-gold"
                  style={{
                    borderColor: active ? `${color}66` : "var(--line)",
                    background: active ? "rgba(5,5,5,0.7)" : "rgba(5,5,5,0.35)",
                    boxShadow: active
                      ? `0 0 0 1px ${color}55, 0 8px 24px -10px ${color}`
                      : undefined,
                  }}
                >
                  <div
                    className="relative grid h-6 w-6 shrink-0 place-items-center rounded-md"
                    style={{ background: `${color}1f`, boxShadow: `inset 0 0 0 1px ${color}33` }}
                  >
                    <Icon className="h-3 w-3" style={{ color }} />
                  </div>
                  <span className="flex-1 truncate text-[12px] font-medium text-foreground/90">
                    {title}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Drawer de detalle */}
      {open && (
        <div
          className="animate-in fade-in slide-in-from-top-1 border-t px-6 py-5 md:px-7"
          style={{
            borderColor: "var(--line)",
            background: "rgba(5,5,5,0.4)",
            boxShadow: `inset 0 1px 0 ${open.color}33`,
          }}
        >
          <div className="flex max-w-3xl items-start gap-4">
            <div
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg"
              style={{
                background: `${open.color}1f`,
                boxShadow: `inset 0 0 0 1px ${open.color}55`,
              }}
            >
              <open.Icon className="h-5 w-5" style={{ color: open.color }} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex items-center justify-between gap-3">
                <h4 className="text-sm font-semibold tracking-tight">{open.title}</h4>
                <button
                  onClick={() => setOpenIdx(null)}
                  className="font-mono text-[9.5px] uppercase tracking-wider text-muted-foreground hover:text-foreground"
                >
                  Cerrar
                </button>
              </div>
              <p className="mb-3 text-[12.5px] leading-relaxed text-muted-foreground">
                {open.detail}
              </p>
              <div
                className="rounded-md border px-3 py-2 text-[12px] italic"
                style={{
                  background: `${open.color}10`,
                  borderColor: `${open.color}40`,
                  color: `${open.color}cc`,
                }}
              >
                <span className="mr-2 font-mono text-[8.5px] uppercase tracking-wider not-italic opacity-70">
                  Ejemplo
                </span>
                {open.example}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Fase 7: Listo / Activar ----------

function StepYoureSet({
  config,
  onFinish,
}: {
  config: ConfigShape;
  onFinish: (finalConfig?: ConfigShape) => void;
}) {
  type Phase = "idle" | "installing" | "success" | "error";
  const [phase, setPhase] = useState<Phase>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const activating = phase === "installing";

  // Activar es PURE-BROWSER. El aggregator ya corrió en la terminal del
  // usuario como parte de `bun run setup` (que también copió la skill /dream
  // e instaló el cron de launchd). Este botón solo commitea las preferencias
  // recolectadas por el wizard a localStorage y cierra el modal. Sin fetch,
  // sin race, sin loop.
  const activate = useCallback(() => {
    if (activating) return;
    let finalConfig: ConfigShape;
    try {
      finalConfig = serializeConfig({
        ...config,
        createdAt: new Date().toISOString(),
      }).config;
    } catch (err) {
      console.error("[setup] config is not serializable:", err);
      setErrorMessage(err instanceof Error ? err.message : "La configuración no es serializable.");
      setPhase("error");
      return;
    }
    setErrorMessage(null);
    setPhase("installing");
    const written = persistInstalledConfig(finalConfig, true);
    if (!written) {
      setErrorMessage(
        "No se pudo escribir a localStorage — prueba con otro browser o desactiva el modo privado.",
      );
      setPhase("error");
      return;
    }
    setPhase("success");
    // Ventana breve de celebración antes de que el modal se desmonte.
    setTimeout(() => {
      onFinish(finalConfig);
    }, 600);
  }, [activating, config, onFinish]);

  return (
    <div className="max-w-xl">
      {/* Hero "imperio online" — solo en la fase final. */}
      <div
        className="relative mb-7 aspect-[16/9] overflow-hidden rounded-[12px] border"
        style={{
          borderColor: "color-mix(in oklab, var(--gold) 25%, transparent)",
          boxShadow: "0 24px 64px -20px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,224,145,0.1)",
        }}
      >
        <img
          src={setupImperioOnline}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
        <StageCorners className="m-2" />
      </div>

      <Eyebrow>Listo</Eyebrow>
      <H1>Tu imperio está listo.</H1>
      <Sub>
        Un click y escribimos tu configuración + buscamos tu actividad real de IA; si todavía no
        tienes historial, verás el dashboard con datos de ejemplo hasta que la tengas. Revierte
        cuando quieras desde{" "}
        <span className="font-mono text-foreground/80">
          Configuración → Volver a correr el wizard
        </span>
        .
      </Sub>

      <button
        onClick={activate}
        disabled={activating || phase === "success"}
        className="group relative mb-4 inline-flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-[10px] px-5 py-4 text-base font-bold transition-all hover:scale-[1.01] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-85 disabled:hover:scale-100"
        style={GOLD_BTN_STYLE}
      >
        <span className="relative inline-flex items-center justify-center gap-2.5">
          {phase === "success" ? (
            <>
              <Check className="h-5 w-5" strokeWidth={3} /> Listo — abriendo dashboard…
            </>
          ) : phase === "installing" ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" /> Activando…
            </>
          ) : (
            <>
              Activar ahora{" "}
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-0.5" />
            </>
          )}
        </span>
      </button>

      {phase === "error" && (
        <div
          className="mb-4 rounded-[10px] border px-4 py-3 text-[12.5px] leading-relaxed"
          style={{
            borderColor: `${J.orange}4d`,
            background: `${J.orange}0f`,
            color: "color-mix(in oklab, var(--foreground) 90%, transparent)",
          }}
        >
          <div
            className="mb-1 flex items-center gap-1.5 font-semibold"
            style={{ color: "var(--foreground)" }}
          >
            <AlertTriangle className="h-3.5 w-3.5" style={{ color: J.orange }} /> No se pudo guardar
            tu configuración
          </div>
          <p>
            Haz clic en Activar de nuevo. Si vuelve a fallar, el detalle de abajo indica la causa.
          </p>
          {errorMessage && <p className="mt-2 text-[11px] opacity-60">Detalle: {errorMessage}</p>}
        </div>
      )}

      {/* Saltar TAMBIÉN persiste: onFinish() sin args hace que StepContent
          construya {...config, createdAt} y lo persista con just-installed
          (comportamiento heredado del v1, conservado a propósito). */}
      <button
        onClick={() => onFinish()}
        className="inline-flex w-full items-center justify-center gap-2 rounded-[10px] px-4 py-2.5 text-[12.5px] transition-colors hover:bg-white/5"
        style={{ color: "color-mix(in oklab, var(--foreground) 55%, transparent)" }}
      >
        Saltar y abrir el dashboard
      </button>
    </div>
  );
}
