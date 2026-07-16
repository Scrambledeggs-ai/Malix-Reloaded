/*
 * Agente Hermes — página de integración, skin JARVIS v2.
 *
 * Reescritura del skin índigo v1 sobre los tokens del design system JARVIS
 * (Orbitron/Rajdhani/JetBrains Mono, dorado dominante, paneles glass).
 * El branding de Hermes se mantiene con su color de identidad #FFD21E en
 * acentos — mismo color con el que el resto de la app marca al agente.
 *
 * Contrato funcional (docs-dev/v2-jarvis/mapa-hermes.md): banner + gate de
 * instalación + banner demo + connections strip + status bar (4 cards) +
 * chat + prompts útiles + CLI cheatsheet. El dead code del fork original
 * (Pantheon, GitHub Sync, Memory section, Skills library, mocks con números
 * fabricados) fue ELIMINADO en esta reescritura.
 *
 * GATE DE HONESTIDAD CENTRAL: sin Hermes instalado no se muestra ningún
 * dato — solo la instrucción de terminal. El demo es opt-in explícito y
 * siempre lleva su banner ámbar visible.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowUp, CheckCircle2, Loader2, Paperclip, Send, Zap } from "lucide-react";
import { ContentPage } from "@/components/jarvis/stage";
import { StageCorners } from "@/components/jarvis/hud";
import { J } from "@/components/jarvis/palette";
import hermesLogo from "@/assets/hermes-agent.webp";
import hermesPortrait from "@/assets/hermes-portrait.webp";
// Pantheon Romano — busts marble × cyberpunk. Los usa el sidebar colapsado
// del chat como avatar determinista por sesión (mismo rostro entre reloads).
import bustMercurius from "@/assets/pantheon-roman/mercurius.webp";
import bustSibylla from "@/assets/pantheon-roman/sibylla.webp";
import bustMinerva from "@/assets/pantheon-roman/minerva.webp";
import bustCicero from "@/assets/pantheon-roman/cicero.webp";
import bustApollo from "@/assets/pantheon-roman/apollo.webp";
import bustDaedalus from "@/assets/pantheon-roman/daedalus.webp";
import bustVulcanus from "@/assets/pantheon-roman/vulcanus.webp";
import bustSeneca from "@/assets/pantheon-roman/seneca.webp";
import bustVitruvius from "@/assets/pantheon-roman/vitruvius.webp";
import bustSaturnus from "@/assets/pantheon-roman/saturnus.webp";
// Marcas de providers — Simple Icons 404ea los logos de IA con trademark
// (openai, etc.), así que bundleamos fallbacks locales para que la card de
// modelo siempre muestre una marca real y nunca un placeholder roto.
import logoOpenAI from "@/assets/logos/openai.png";
import logoOpenAIGpt5 from "@/assets/logos/openai-gpt5.webp";
import logoCodex from "@/assets/logos/codex.png";
import logoCopilot from "@/assets/logos/copilot.svg";
import logoOpenRouter from "@/assets/logos/openrouter.webp";
import logoGeminiColor from "@/assets/logos/gemini-color.svg";
import logoClaude from "@/assets/claude-logo.webp";
// Logos locales del connections strip — mismo criterio: Simple Icons no
// sirve muchos de estos slugs, espejamos el mapa local del dashboard.
import logoTelegram from "@/assets/logos/telegram.webp";
import logoNotion from "@/assets/logos/notion.png";
import logoSupabase from "@/assets/logos/supabase.webp";
import logoZapier from "@/assets/logos/zapier.webp";
import logoApify from "@/assets/logos/apify.png";
import logoCanva from "@/assets/logos/canva.webp";
import logoFirecrawl from "@/assets/logos/firecrawl.webp";
import logoGamma from "@/assets/logos/gamma.png";
import logoNotebookLM from "@/assets/logos/notebooklm.webp";
import logoPinecone from "@/assets/logos/pinecone.svg";
// PNG en vez de SVG: a tamaños chicos los gradientes radiales del SVG de
// Obsidian se aplanan a una silueta monocroma; el PNG conserva el detalle.
import logoObsidian from "@/assets/logos/obsidian.webp";
import logoGoogleDrive from "@/assets/logos/googledrive.svg";
import logoGoogleCalendar from "@/assets/logos/googlecalendar.svg";
import logoGmail from "@/assets/logos/gmail.svg";
import logoYouTube from "@/assets/logos/youtube.svg";
import logoN8N from "@/assets/logos/n8n.svg";
import logoGranola from "@/assets/logos/granola.png";
import logoHiggsfield from "@/assets/logos/higgsfield.png";
import logoStitch from "@/assets/logos/stitch.png";

// ────────────────────────────────────────────────────────────────────────────
// Tokens de marca Hermes sobre la base JARVIS.
// HERMES (#FFD21E) es el color de identidad del agente en toda la app
// (app-sidebar, agentes despiertos) — acá tiñe acentos, no superficies.
// ────────────────────────────────────────────────────────────────────────────
const HERMES = "#FFD21E";
const HERMES_GLOW = "rgba(255, 210, 30, 0.35)";
const HERMES_SOFT = "rgba(255, 210, 30, 0.10)";
// Ámbar de advertencia (needs_setup / modo demo) — J.orange del handoff.
const WARN = J.orange;
// Verde solo-positivo (conectado / en línea) — J.green.
const OK = J.green;

const HERMES_LOCAL_LOGOS: Record<string, string> = {
  telegram: logoTelegram,
  notion: logoNotion,
  supabase: logoSupabase,
  zapier: logoZapier,
  apify: logoApify,
  canva: logoCanva,
  firecrawl: logoFirecrawl,
  gamma: logoGamma,
  notebooklm: logoNotebookLM,
  googlenotebooklm: logoNotebookLM,
  pinecone: logoPinecone,
  obsidian: logoObsidian,
  googledrive: logoGoogleDrive,
  googlecalendar: logoGoogleCalendar,
  gmail: logoGmail,
  youtube: logoYouTube,
  n8n: logoN8N,
  n8nmcp: logoN8N,
  granola: logoGranola,
  higgsfield: logoHiggsfield,
  stitch: logoStitch,
  openai: logoOpenAIGpt5,
  openrouter: logoOpenRouter,
  copilot: logoCopilot,
  googlegemini: logoGeminiColor,
  // Aliases — varios slugs que apuntan a la misma marca.
  ccgeminiplugin: logoGeminiColor,
  "gemini-plugin": logoGeminiColor,
  // Familia Codex — todas las sub-tools comparten la marca verde.
  codex: logoCodex,
  "codex-documents": logoCodex,
  "codex-spreadsheets": logoCodex,
  "codex-presentations": logoCodex,
  "codex-computer-use": logoCodex,
  "codex-browser-use": logoCodex,
  "codex-plugin": logoCodex,
  // Anthropic en el strip usa la C de Claude, igual que el chip de persona.
  anthropic: logoClaude,
  claude: logoClaude,
};

// Slugs que Simple Icons sirve de forma confiable — mantenemos el fetch
// corto. Todo lo demás tiene PNG local arriba o cae al fallback de inicial,
// así nunca renderizamos una imagen rota.
const SIMPLE_ICON_SLUGS = new Set([
  "github",
  "huggingface",
  "nvidia",
  "perplexity",
  "mistralai",
  "ollama",
  "discord",
  "slack",
  "whatsapp",
  "signal",
  "twilio",
  "resend",
  "sendgrid",
  "obsidian",
  "fireflies",
  "pipedream",
  "n8n",
  "n8nmcp",
  "granola",
  "stitch",
  "higgsfield",
  "mercury",
  "youtube",
]);

// Fondos tintados para el fallback de inicial-letra cuando ni el mapa local
// ni Simple Icons cubren un slug. Paleta JARVIS: azul / dorado / verde / crema.
function fallbackBgFromSlug(slug: string): string {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  const palette = [J.blue, J.gold, J.green, J.cream];
  return palette[h % palette.length];
}

// Avatares del Pantheon, ordenados 01..10 — cada sesión del sidebar
// colapsado elige uno vía hash estable del id, así conserva la misma cara
// entre reloads.
const PANTHEON_AVATARS = [
  bustMercurius,
  bustSibylla,
  bustMinerva,
  bustCicero,
  bustApollo,
  bustDaedalus,
  bustVulcanus,
  bustSeneca,
  bustVitruvius,
  bustSaturnus,
] as const;

function avatarForSessionId(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PANTHEON_AVATARS[h % PANTHEON_AVATARS.length];
}

// Avatar por perfil: persona id → bust bundled. Cubre también los ids
// griegos legacy en disco para que sesiones viejas rendericen la cara nueva.
const PERSONA_AVATAR_BY_ID: Record<string, string> = {
  mercurius: bustMercurius,
  sibylla: bustSibylla,
  minerva: bustMinerva,
  cicero: bustCicero,
  apollo: bustApollo,
  daedalus: bustDaedalus,
  vulcanus: bustVulcanus,
  seneca: bustSeneca,
  vitruvius: bustVitruvius,
  saturnus: bustSaturnus,
  // Backward-compat: ids griegos viejos → bust romano equivalente.
  messenger: bustMercurius,
  oracle: bustSibylla,
  athena: bustMinerva,
  scribe: bustCicero,
  orpheus: bustApollo,
  labyrinth: bustDaedalus,
  alchemist: bustVulcanus,
  philosopher: bustSeneca,
  mapmaker: bustVitruvius,
  mercury: bustSaturnus,
};

function avatarForProfile(profileName: string | null | undefined): string | null {
  if (!profileName) return null;
  return PERSONA_AVATAR_BY_ID[profileName.toLowerCase()] ?? null;
}

// Handler de wheel compartido — Chrome/Safari tienen un "scroll latch" que
// pausa el scroll de página ~150ms cuando la rueda toca el borde de un
// scroller anidado. Lo bypasseamos reenviando el wheel a la ventana cuando
// el scroller interno no puede (o no debe) consumirlo.
function forwardWheelAtBoundary(e: React.WheelEvent<HTMLElement>): void {
  const el = e.currentTarget;
  const dy = e.deltaY;
  if (dy === 0) return;
  const scrollable = el.scrollHeight > el.clientHeight + 1;
  if (!scrollable) {
    e.preventDefault();
    window.scrollBy({ top: dy });
    return;
  }
  const atTop = el.scrollTop <= 0;
  const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
  if ((dy < 0 && atTop) || (dy > 0 && atBottom)) {
    e.preventDefault();
    window.scrollBy({ top: dy });
  }
}

// Clipboard con fallback — navigator.clipboard falla silenciosamente en
// contextos no-secure (dev server); el textarea oculto + execCommand
// funciona en todos los entornos de desarrollo.
async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* cae al fallback */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Tipos de datos (espejo de los endpoints /__hermes_* de vite.config.ts)
// ────────────────────────────────────────────────────────────────────────────

interface HermesStatus {
  installed: boolean;
  binPath: string | null;
  version: string | null;
  configured: boolean;
  defaultModel: string | null;
  provider: string | null;
  providerKeyName: string | null;
  hasProviderKey: boolean;
  needsSetup: boolean;
  envPath: string;
}

interface HermesSession {
  id: string;
  model: string | null;
  platform: string | null;
  messageCount: number;
  startedAt: string | null;
  lastUpdated: string | null;
  firstUserMessage: string | null;
  /** Perfil bajo el que corrió la sesión (cuando Hermes lo escribe; las
   *  sesiones viejas pueden traer null y caen al avatar por hash). */
  profile?: string | null;
}

interface HermesMemoryProfile {
  name: string;
  hasMemory: boolean;
  hasUser: boolean;
  hasSoul: boolean;
}

interface HermesMemoryData {
  hermesHome: string;
  user: { content: string; charCount: number; charLimit: number; path: string };
  memory: { content: string; charCount: number; charLimit: number; path: string };
  soul: { content: string; charCount: number; isTemplate: boolean; path: string };
  provider: {
    active: string | null;
    available: Array<{ name: string; needsKey: boolean }>;
  };
  profiles: HermesMemoryProfile[];
  sessionCount: number;
  skillCount: number;
}

interface LiveIntegration {
  name: string;
  slug: string;
  connected: boolean;
  color: string; // hex de 6 chars (sin #)
  tagline?: string;
}

interface HermesConnection {
  // "service" = integración CLI que Hermes usa vía skill (GitHub con `gh`,
  // etc.). Se detecta probeando el comando de auth-status del CLI.
  kind: "provider" | "gateway" | "mcp" | "memory" | "service";
  name: string;
  slug: string;
  status: "connected" | "needs_setup";
}

// ────────────────────────────────────────────────────────────────────────────
// Modo demo — para screen-recordings y walkthroughs. Con el flag activo,
// todos los hooks de datos cortocircuitan a data de ejemplo. Persiste en
// localStorage hasta que el usuario sale explícitamente, y SIEMPRE lleva
// el banner ámbar visible (gate de honestidad).
// ────────────────────────────────────────────────────────────────────────────
const DEMO_MODE_KEY = "motor-agentico.hermes.demo-mode.v1";

function readDemoMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(DEMO_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

function setDemoMode(on: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (on) window.localStorage.setItem(DEMO_MODE_KEY, "1");
    else window.localStorage.removeItem(DEMO_MODE_KEY);
    // StorageEvent sintético para que los listeners de la página refetcheen.
    window.dispatchEvent(new StorageEvent("storage", { key: DEMO_MODE_KEY }));
  } catch {
    /* ignorar */
  }
}

function useDemoMode(): boolean {
  // Arranca false en server Y cliente para que el HTML de SSR calce con el
  // primer render (leer localStorage durante render rompe hidratación si
  // demo está persistido); el valor real carga en el effect.
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    setDemo(readDemoMode());
    const onStorage = (e: StorageEvent) => {
      if (e.key === DEMO_MODE_KEY || e.key === null) {
        setDemo(readDemoMode());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return demo;
}

// Data de ejemplo — afinada para verse realista en cada superficie visible:
// status bar, connections strip, sesiones, memoria, actividad.
const DEMO_STATUS: HermesStatus = {
  installed: true,
  binPath: "/Users/operator/.local/bin/hermes",
  version: "Hermes Agent v0.13.0 (2026.5.7)",
  configured: true,
  defaultModel: "gpt-5.5",
  provider: "openai-codex",
  providerKeyName: null,
  hasProviderKey: true,
  needsSetup: false,
  envPath: "/Users/operator/.hermes/.env",
};

const DEMO_SESSIONS: HermesSession[] = [
  {
    id: "20260512_171559_demo1",
    model: "gpt-5.5",
    platform: "telegram",
    messageCount: 84,
    startedAt: "2026-05-12T17:15:59",
    lastUpdated: new Date(Date.now() - 2 * 60_000).toISOString(),
    firstUserMessage: "hey, ¿me ayudas a preparar la llamada del lanzamiento?",
    profile: null,
  },
  {
    id: "20260512_131012_demo2",
    model: "claude-opus-4.7",
    platform: "telegram",
    messageCount: 67,
    startedAt: "2026-05-12T13:10:12",
    lastUpdated: new Date(Date.now() - 35 * 60_000).toISOString(),
    firstUserMessage: "revisa el diff del refactor de auth",
    profile: "athena",
  },
  {
    id: "20260512_122948_demo3",
    model: "gpt-5.5",
    platform: "cli",
    messageCount: 42,
    startedAt: "2026-05-12T12:29:48",
    lastUpdated: new Date(Date.now() - 4 * 3_600_000).toISOString(),
    firstUserMessage: "resume las notas de investigación de ayer",
    profile: "labyrinth",
  },
  {
    id: "20260511_181233_demo4",
    model: "claude-sonnet-4.5",
    platform: "cli",
    messageCount: 28,
    startedAt: "2026-05-11T18:12:33",
    lastUpdated: new Date(Date.now() - 26 * 3_600_000).toISOString(),
    firstUserMessage: "redacta un post de lanzamiento para el feature nuevo",
    profile: null,
  },
  {
    id: "20260511_094413_demo5",
    model: "gpt-5.5",
    platform: "telegram",
    messageCount: 19,
    startedAt: "2026-05-11T09:44:13",
    lastUpdated: new Date(Date.now() - 36 * 3_600_000).toISOString(),
    firstUserMessage: "agenda las llamadas de check-in de mañana",
    profile: "mercury",
  },
  {
    id: "20260510_213411_demo6",
    model: "gpt-5.5",
    platform: "telegram",
    messageCount: 53,
    startedAt: "2026-05-10T21:34:11",
    lastUpdated: new Date(Date.now() - 44 * 3_600_000).toISOString(),
    firstUserMessage: "¿cuál es la jugada en el hilo de pricing?",
    profile: "athena",
  },
  {
    id: "20260510_141207_demo7",
    model: "claude-opus-4.7",
    platform: "cli",
    messageCount: 36,
    startedAt: "2026-05-10T14:12:07",
    lastUpdated: new Date(Date.now() - 52 * 3_600_000).toISOString(),
    firstUserMessage: "explícame el árbol de decisión de la persona labyrinth",
    profile: "labyrinth",
  },
  {
    id: "20260509_201833_demo8",
    model: "gpt-5.5",
    platform: "telegram",
    messageCount: 22,
    startedAt: "2026-05-09T20:18:33",
    lastUpdated: new Date(Date.now() - 70 * 3_600_000).toISOString(),
    firstUserMessage: "saca los pedidos de GTM de los standups de esta semana",
    profile: null,
  },
  {
    id: "20260509_103442_demo9",
    model: "gpt-5.5",
    platform: "cli",
    messageCount: 14,
    startedAt: "2026-05-09T10:34:42",
    lastUpdated: new Date(Date.now() - 81 * 3_600_000).toISOString(),
    firstUserMessage: "arranca la consolidación semanal de memoria",
    profile: "mercury",
  },
  {
    id: "20260508_165524_demo10",
    model: "claude-sonnet-4.5",
    platform: "telegram",
    messageCount: 47,
    startedAt: "2026-05-08T16:55:24",
    lastUpdated: new Date(Date.now() - 97 * 3_600_000).toISOString(),
    firstUserMessage: "dame cinco hooks para el próximo hilo",
    profile: "orpheus",
  },
  {
    id: "20260508_092011_demo11",
    model: "gpt-5.5",
    platform: "cli",
    messageCount: 31,
    startedAt: "2026-05-08T09:20:11",
    lastUpdated: new Date(Date.now() - 105 * 3_600_000).toISOString(),
    firstUserMessage: "audita el soul.md buscando preferencias viejas",
    profile: "philosopher",
  },
  {
    id: "20260507_223301_demo12",
    model: "gpt-5.5",
    platform: "telegram",
    messageCount: 12,
    startedAt: "2026-05-07T22:33:01",
    lastUpdated: new Date(Date.now() - 130 * 3_600_000).toISOString(),
    firstUserMessage: "descíframe este brief de tipografía",
    profile: null,
  },
];

const DEMO_INTEGRATIONS: LiveIntegration[] = [
  { name: "Anthropic API", slug: "anthropic", connected: true, color: "D97757" },
  { name: "OpenAI Codex", slug: "codex", connected: true, color: "10A37F" },
  { name: "Telegram", slug: "telegram", connected: true, color: "26A5E4" },
  { name: "Notion", slug: "notion", connected: true, color: "FFFFFF" },
  { name: "Gmail", slug: "gmail", connected: true, color: "EA4335" },
  { name: "Google Drive", slug: "googledrive", connected: true, color: "4285F4" },
  { name: "Google Calendar", slug: "googlecalendar", connected: true, color: "4285F4" },
  { name: "Obsidian", slug: "obsidian", connected: true, color: "7C3AED" },
  { name: "Supabase", slug: "supabase", connected: true, color: "3FCF8E" },
  { name: "Granola", slug: "granola", connected: true, color: "FFE6CB" },
  { name: "Higgsfield", slug: "higgsfield", connected: true, color: "FFE6CB" },
  { name: "Stitch", slug: "stitch", connected: true, color: "FFE6CB" },
  { name: "n8n", slug: "n8n", connected: true, color: "EA4B71" },
];

const DEMO_CONNECTIONS: HermesConnection[] = [
  { kind: "provider", name: "openai-codex", slug: "openai", status: "connected" },
  { kind: "provider", name: "anthropic", slug: "anthropic", status: "connected" },
  { kind: "gateway", name: "Telegram", slug: "telegram", status: "connected" },
  { kind: "gateway", name: "Email", slug: "resend", status: "connected" },
  { kind: "service", name: "GitHub", slug: "github", status: "connected" },
];

const DEMO_MEMORY: HermesMemoryData = {
  hermesHome: "/Users/operator/.hermes",
  user: {
    content:
      "# Memoria del Operador\n\nNombre: Operador\nRol: operador de automatizaciones con IA\nPrefiere: feedback directo y brutalmente honesto. Sin halagos.\nProyectos activos: lanzamiento de feature nueva, drops de contenido semanales.",
    charCount: 1842,
    charLimit: 8000,
    path: "/Users/operator/.hermes/memories/USER.md",
  },
  memory: {
    content:
      "# Memoria de Hermes\n\n## Preferencias del operador\n- Quiere respuestas cortas\n- Le gusta la estética del laberinto\n\n## Trabajo activo\n- Construyendo el dashboard Motor Agéntico\n- Afinando las personas de Hermes",
    charCount: 2548,
    charLimit: 12000,
    path: "/Users/operator/.hermes/memories/MEMORY.md",
  },
  soul: {
    content:
      "# SOUL\n\nSoy Hermes. Corro en esta máquina. Recuerdo lo que importa.\nHablo con precisión calmada. Nunca halago.",
    charCount: 312,
    isTemplate: false,
    path: "/Users/operator/.hermes/SOUL.md",
  },
  provider: {
    active: "openai-codex",
    available: [
      { name: "openai-codex", needsKey: false },
      { name: "anthropic", needsKey: false },
    ],
  },
  profiles: [],
  sessionCount: 5,
  skillCount: 12,
};

// ────────────────────────────────────────────────────────────────────────────
// Hooks de datos. TODOS llevan `demo` en la queryKey (prefijo 'hermes-')
// para que el modo demo cortocircuite todo a la vez y la invalidación por
// prefijo del banner demo los alcance.
// ────────────────────────────────────────────────────────────────────────────

function useHermesStatus() {
  const demo = useDemoMode();
  return useQuery<HermesStatus>({
    queryKey: ["hermes-status", demo],
    queryFn: async () => {
      if (demo) return DEMO_STATUS;
      const res = await fetch("/__hermes_status");
      if (!res.ok) throw new Error(`status ${res.status}`);
      return res.json();
    },
    // staleTime 0 + poll 4s a propósito: Hermes puede instalarse o
    // desinstalarse out-of-band (terminal) y la página debe reflejarlo en
    // segundos, no cachear un estado stale. Los middlewares de vite cachean
    // server-side para que este poll sea barato — NO "optimizar" esto.
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: 4000,
  });
}

function useHermesConnections() {
  const demo = useDemoMode();
  return useQuery<{ connections: HermesConnection[] }>({
    queryKey: ["hermes-connections", demo],
    queryFn: async () => {
      if (demo) return { connections: DEMO_CONNECTIONS };
      const res = await fetch("/__hermes_connections");
      if (!res.ok) throw new Error(`status ${res.status}`);
      return res.json();
    },
    staleTime: 20_000,
    refetchOnWindowFocus: true,
  });
}

function useHermesIntegrations() {
  const demo = useDemoMode();
  return useQuery<{ integrations: LiveIntegration[] }>({
    queryKey: ["hermes-integrations", demo],
    queryFn: async () => {
      if (demo) return { integrations: DEMO_INTEGRATIONS };
      const res = await fetch("/__live-data");
      if (!res.ok) throw new Error(`status ${res.status}`);
      const j = await res.json();
      // Único campo de live-data que esta ruta consume: integrations.
      const list = Array.isArray(j?.integrations) ? (j.integrations as LiveIntegration[]) : [];
      return { integrations: list };
    },
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

function useHermesMemory() {
  const demo = useDemoMode();
  return useQuery<HermesMemoryData>({
    queryKey: ["hermes-memory", demo],
    queryFn: async () => {
      if (demo) return DEMO_MEMORY;
      const res = await fetch("/__hermes_memory");
      if (!res.ok) throw new Error(`status ${res.status}`);
      return res.json();
    },
    staleTime: 10_000,
    refetchOnWindowFocus: true,
  });
}

function useHermesSessions() {
  const demo = useDemoMode();
  return useQuery<{ sessions: HermesSession[] }>({
    queryKey: ["hermes-sessions", demo],
    queryFn: async () => {
      if (demo) return { sessions: DEMO_SESSIONS };
      const res = await fetch("/__hermes_sessions");
      if (!res.ok) throw new Error(`status ${res.status}`);
      return res.json();
    },
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  });
}

// ────────────────────────────────────────────────────────────────────────────
// Ruta + shell de página
// ────────────────────────────────────────────────────────────────────────────

export const Route = createFileRoute("/agents/hermes")({
  head: () => ({
    meta: [
      { title: "Agente Hermes — Motor Agéntico" },
      {
        name: "description",
        content: "Hermes: un asistente autónomo que crece contigo.",
      },
    ],
  }),
  component: HermesPage,
});

function HermesPage() {
  const { data: status, isLoading } = useHermesStatus();

  // El shell JARVIS global (topbar + riel + cmdbar + fondo grid/scanlines)
  // ya envuelve esta ruta — acá solo va el contenido dentro de ContentPage.
  return (
    <ContentPage>
      <HermesBanner />
      <HermesDemoBanner />
      {/* Gate de carga: mientras detectamos, JAMÁS afirmar "no instalado". */}
      {isLoading && <HermesLoading />}
      {!isLoading && !status?.installed && (
        <>
          <RunInTerminalCard
            title="Instala Hermes."
            body={
              <>
                Un asistente autónomo que vive en tu servidor, recuerda lo que aprende y se vuelve
                más capaz mientras más corre. Corre esto en tu terminal para instalar el Hermes
                Agent canónico de Nous Research. Cuando termine la instalación, corre{" "}
                <span className="text-gold-hi">hermes setup</span> en la misma terminal para
                configurar el provider, OAuth, modelos y gateways. Recarga esta página al terminar.
              </>
            }
            command="curl -fsSL https://raw.githubusercontent.com/NousResearch/hermes-agent/main/scripts/install.sh | bash"
            hint="~90 segundos · se instala en ~/.hermes · licencia MIT"
          />
          <HermesDemoCTA />
        </>
      )}
      {!isLoading && status?.installed && (
        <>
          <HermesConnectionsStrip />
          <HermesStatusBar status={status} />
          <HermesChat status={status} />
          <HermesPromptsUtiles />
          <HermesCliCheatsheet />
        </>
      )}
    </ContentPage>
  );
}

// Banner de página — header tipográfico JARVIS: panel glass con acento
// Hermes, logo pixel HERMES-AGENT, eyebrow + H1 Orbitron + tagline.
// Identidad propia (sin el cosmos/busto clonado de Nous — no reintroducir).
function HermesBanner() {
  return (
    <div
      className="j-card-corner relative mb-6 overflow-hidden rounded-[10px] border"
      style={{
        borderColor: "var(--line)",
        background: `radial-gradient(120% 160% at 12% -20%, ${HERMES_SOFT}, transparent 55%), var(--hud-panel)`,
      }}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ background: HERMES }}
      />
      <div className="relative flex items-center gap-5 px-6 py-6 md:px-8 md:py-7">
        <img
          src={hermesLogo}
          alt="Hermes"
          className="h-11 w-auto shrink-0 object-contain select-none md:h-14"
          style={{ filter: `drop-shadow(0 4px 18px ${HERMES_GLOW})` }}
        />
        <div className="min-w-0">
          <div
            className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.28em]"
            style={{ color: HERMES }}
          >
            asistente autónomo
          </div>
          <h1 className="font-display text-2xl leading-none font-bold tracking-[0.06em] text-foreground md:text-4xl">
            Hermes
          </h1>
          <p className="mt-2 max-w-[56ch] font-sans text-[13px] leading-relaxed text-muted-foreground md:text-[14px]">
            Un agente que vive en tu servidor, recuerda lo que aprende y se vuelve más capaz
            mientras más corre.
          </p>
        </div>
      </div>
    </div>
  );
}

// Banner de modo demo — strip ámbar SIEMPRE visible mientras demo está on
// (gate de honestidad: jamás mostrar datos de ejemplo sin este aviso).
function HermesDemoBanner() {
  const demo = useDemoMode();
  const queryClient = useQueryClient();
  if (!demo) return null;
  function refresh() {
    // Invalida todas las queries con prefijo 'hermes-' — re-chequea la
    // instalación real sin F5 (útil para verificar un install fresco).
    void queryClient.invalidateQueries({
      predicate: (q) => {
        const k = Array.isArray(q.queryKey) ? q.queryKey[0] : null;
        return typeof k === "string" && k.startsWith("hermes-");
      },
    });
  }
  return (
    <div
      className="mb-4 flex items-center gap-3 rounded-[8px] border px-4 py-2.5"
      style={{
        background: "rgba(239, 159, 39, 0.10)",
        borderColor: "rgba(239, 159, 39, 0.55)",
      }}
    >
      <span
        className="j-pulse inline-block shrink-0 rounded-full"
        style={{
          width: 8,
          height: 8,
          background: WARN,
          boxShadow: "0 0 10px rgba(239, 159, 39, 0.7)",
        }}
      />
      <div className="min-w-0 flex-1">
        <div className="font-mono text-[11px] uppercase tracking-[0.22em]" style={{ color: WARN }}>
          Modo demo
        </div>
        <div className="truncate font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
          Mostrando datos de ejemplo — no estamos consultando a Hermes
        </div>
      </div>
      <button
        type="button"
        onClick={refresh}
        className="border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-foreground transition-colors hover:border-gold"
        style={{ background: "transparent", borderColor: "var(--line)" }}
        title="Verificar si Hermes está instalado (útil tras correr setup)"
      >
        ↻ Reconectar
      </button>
      <button
        type="button"
        onClick={() => {
          setDemoMode(false);
          refresh();
        }}
        className="border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.22em] transition-colors"
        style={{
          background: WARN,
          color: "#0a0a0a",
          borderColor: WARN,
          boxShadow: "0 0 10px rgba(239, 159, 39, 0.4)",
        }}
        title="Dejar de mostrar datos de ejemplo y volver a la vista real de Hermes"
      >
        Salir del demo
      </button>
    </div>
  );
}

// CTA "ver con datos de ejemplo" en la pantalla de instalación — permite
// ver la página poblada antes de instalar Hermes (opt-in explícito).
function HermesDemoCTA() {
  const queryClient = useQueryClient();
  function enable() {
    setDemoMode(true);
    void queryClient.invalidateQueries({
      predicate: (q) => {
        const k = Array.isArray(q.queryKey) ? q.queryKey[0] : null;
        return typeof k === "string" && k.startsWith("hermes-");
      },
    });
  }
  return (
    <div className="mt-6 flex items-center justify-center">
      <button
        type="button"
        onClick={enable}
        className="inline-flex items-center gap-2 rounded-[8px] border px-5 py-3 font-mono text-[11px] uppercase tracking-[0.22em] text-foreground transition-colors hover:border-gold"
        style={{ background: "var(--hud-panel)", borderColor: "var(--line)" }}
        title="Ver cómo se ve la página una vez instalado Hermes"
      >
        <Zap className="h-4 w-4" style={{ color: HERMES }} />O — ver con datos de ejemplo
      </button>
    </div>
  );
}

function HermesLoading() {
  return (
    <div
      className="flex items-center gap-3 rounded-[10px] border p-12"
      style={{ borderColor: "var(--line)", background: "var(--hud-panel)" }}
    >
      <Loader2 className="h-4 w-4 animate-spin text-gold" />
      <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
        Detectando Hermes…
      </span>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Logos de providers — dos niveles: asset local (marcas de IA que Simple
// Icons no hostea) → slug CDN verificado → glifo "❯". Nunca imagen rota.
// ────────────────────────────────────────────────────────────────────────────
const PROVIDER_LOGO_LOCAL: Record<string, string> = {
  openai: logoOpenAIGpt5,
  "openai-codex": logoCodex,
  codex: logoCodex,
  anthropic: logoClaude, // marca real de Claude, no el wordmark de Simple Icons
  claude: logoClaude,
  copilot: logoCopilot,
  openrouter: logoOpenRouter,
  gemini: logoGeminiColor,
  google: logoGeminiColor,
  // Último recurso: marca OpenAI plana que usa el swatch de la model-card
  "openai-fallback": logoOpenAI,
};

const PROVIDER_LOGO_SLUG: Record<string, string> = {
  github: "github",
  huggingface: "huggingface",
  nvidia: "nvidia",
  perplexity: "perplexity",
  mistral: "mistralai",
  ollama: "ollama",
  "ollama-cloud": "ollama",
  nous: "stardock", // sin marca canónica — algo distinguible
};

function ProviderLogoChip({ provider, size = 18 }: { provider: string | null; size?: number }) {
  if (!provider) return null;
  const key = provider.toLowerCase();
  const localSrc = PROVIDER_LOGO_LOCAL[key];
  // La marca del Codex CLI es una nube azul/violeta — hue-rotate la empuja
  // a la familia verde que los usuarios esperan del Codex de VS Code.
  const isCodex = key === "openai-codex" || key === "codex";
  // Corrección visual por logo: cada PNG trae padding/aspecto distinto, así
  // que rebalanceamos por marca para que pesen igual dentro de un chip.
  const inlineScale = key === "anthropic" || key === "claude" ? 0.86 : 1.0;
  if (localSrc) {
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center"
        style={{ width: size, height: size }}
      >
        <img
          src={localSrc}
          alt={`logo de ${provider}`}
          className="object-contain"
          style={{
            width: size * inlineScale,
            height: size * inlineScale,
            filter: isCodex ? "hue-rotate(140deg) saturate(1.3) brightness(1.05)" : undefined,
          }}
          loading="lazy"
        />
      </span>
    );
  }
  const slug = PROVIDER_LOGO_SLUG[key];
  if (!slug) {
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center font-mono text-muted-foreground"
        style={{ width: size, height: size, fontSize: size * 0.6 }}
      >
        ❯
      </span>
    );
  }
  return (
    <img
      src={`https://cdn.simpleicons.org/${slug}/F0ECE0`}
      alt={`logo de ${provider}`}
      className="shrink-0 object-contain"
      style={{ width: size, height: size }}
      loading="lazy"
      onError={(e) => {
        (e.currentTarget as HTMLImageElement).style.display = "none";
      }}
    />
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Connections strip — toggle HERMES/GLOBAL + marquee CSS.
//   HERMES → lo que Hermes puede usar de verdad (providers, gateways, MCP).
//   GLOBAL → integraciones de la máquina desde /__live-data.
// El modo persiste en localStorage. Marquee solo con >6 items.
// ────────────────────────────────────────────────────────────────────────────
type ConnMode = "hermes" | "global";
const CONN_MODE_KEY = "motor-agentico.hermes.conn-mode";
const KIND_LABEL: Record<string, string> = {
  provider: "modelo",
  gateway: "canal",
  mcp: "mcp",
  memory: "memoria",
  service: "servicio",
};

function HermesConnectionsStrip() {
  // SSR-safe: arranca en "hermes" y el valor persistido carga post-mount
  // (leer localStorage durante el primer render rompería la hidratación).
  const [mode, setModeState] = useState<ConnMode>("hermes");
  useEffect(() => {
    try {
      const v = window.localStorage.getItem(CONN_MODE_KEY);
      if (v === "hermes" || v === "global") setModeState(v);
    } catch {
      /* ignorar */
    }
  }, []);
  // Persistimos en el handler (no en un effect) para no clobberear el valor
  // guardado con el default antes de que cargue.
  function setMode(m: ConnMode) {
    setModeState(m);
    try {
      window.localStorage.setItem(CONN_MODE_KEY, m);
    } catch {
      /* ignorar */
    }
  }

  const { data: hermesData } = useHermesConnections();
  const { data: globalData } = useHermesIntegrations();

  // Normalizamos ambos shapes a uno solo para que el loop del marquee sea
  // agnóstico al modo. Las conexiones de Hermes traen `kind` explícito; las
  // integraciones globales se muestran como "integration".
  type Row = { name: string; slug: string; kindLabel: string; color: string; status: string };
  const rows: Row[] =
    mode === "hermes"
      ? (hermesData?.connections ?? []).map((c) => ({
          name: c.name,
          slug: c.slug,
          kindLabel: KIND_LABEL[c.kind] ?? c.kind,
          color: "F0ECE0",
          status: c.status,
        }))
      : (globalData?.integrations ?? [])
          .filter((i) => i.connected)
          .map((i) => ({
            name: i.name,
            slug: i.slug,
            kindLabel: "integración",
            color: i.color,
            status: "connected",
          }));

  if (rows.length === 0 && mode === "hermes") {
    // Empty state honesto — Hermes instalado pero sin auths/gateways aún.
    // El toggle queda visible para poder flipear a Global.
    return (
      <section
        className="relative mb-5 overflow-hidden rounded-[8px] border"
        style={{ borderColor: "var(--line)", background: "var(--hud-panel)" }}
      >
        <div className="flex items-stretch">
          <ConnectionsModeToggle mode={mode} setMode={setMode} />
          <div className="flex items-center px-4 py-3 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Hermes aún no tiene conexiones · ejecuta{" "}
            <span className="ml-1.5 text-gold-hi">hermes setup</span>
          </div>
        </div>
      </section>
    );
  }

  const useMarquee = rows.length > 6;
  const durationSec = Math.max(18, rows.length * 3);
  return (
    <section
      className="relative mb-5 overflow-hidden rounded-[8px] border"
      style={{ borderColor: "var(--line)", background: "var(--hud-panel)" }}
    >
      {/* Keyframes inline: autocontenidos para que el marquee sobreviva a la
          limpieza del bloque .hermes-skin en styles.css. La lista se duplica
          y se desliza -50% (seam invisible). Respeta reduced-motion. */}
      {useMarquee && (
        <style>{`
          @keyframes hermes-conn-marquee {
            from { transform: translateX(0); }
            to { transform: translateX(-50%); }
          }
          @media (prefers-reduced-motion: reduce) {
            .hermes-conn-track { animation: none !important; }
          }
        `}</style>
      )}
      <div className="flex items-stretch">
        <ConnectionsModeToggle mode={mode} setMode={setMode} />
        <div className="relative flex flex-1 items-center overflow-hidden">
          {useMarquee && (
            <>
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 right-0 z-10"
                style={{
                  width: 60,
                  background: "linear-gradient(90deg, rgba(5,5,5,0) 0%, rgba(5,5,5,0.55) 100%)",
                }}
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-0 z-10"
                style={{
                  width: 30,
                  background: "linear-gradient(270deg, rgba(5,5,5,0) 0%, rgba(5,5,5,0.55) 100%)",
                }}
              />
            </>
          )}
          <div
            className={useMarquee ? "hermes-conn-track flex" : "flex w-full justify-center"}
            style={
              useMarquee
                ? {
                    animation: `hermes-conn-marquee ${durationSec}s linear infinite`,
                    width: "max-content",
                  }
                : undefined
            }
          >
            {(useMarquee ? [...rows, ...rows] : rows).map((r, idx) => (
              <div
                key={`${r.name}-${idx}`}
                className="flex shrink-0 items-center gap-2 border-r px-3.5 py-2.5"
                style={{ borderColor: "var(--line)" }}
                title={`${r.kindLabel} · ${r.name}`}
              >
                <ConnectionLogo slug={r.slug} name={r.name} color={r.color} />
                <span className="max-w-[160px] truncate font-mono text-[11px] tracking-[0.04em] text-foreground">
                  {r.name}
                </span>
                <span
                  className="inline-block shrink-0 rounded-full"
                  style={{
                    width: 6,
                    height: 6,
                    background: r.status === "connected" ? OK : WARN,
                    boxShadow:
                      r.status === "connected"
                        ? "0 0 6px rgba(54, 217, 138, 0.7)"
                        : "0 0 6px rgba(239, 159, 39, 0.6)",
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function ConnectionsModeToggle({
  mode,
  setMode,
}: {
  mode: ConnMode;
  setMode: (m: ConnMode) => void;
}) {
  return (
    <div
      className="relative z-10 flex shrink-0 items-center border-r px-3"
      style={{ borderColor: "var(--line)", background: "rgba(5,5,5,0.4)" }}
    >
      <div className="flex items-center">
        {(["hermes", "global"] as ConnMode[]).map((m, i) => {
          const active = mode === m;
          return (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className="border px-2.5 py-1.5 font-mono text-[9.5px] uppercase tracking-[0.22em] transition-colors"
              style={{
                background: active ? "var(--gold)" : "transparent",
                color: active ? "#0a0a0a" : "var(--muted-foreground)",
                borderColor: active ? "var(--gold)" : "var(--line)",
                borderLeftWidth: i === 0 ? 1 : 0,
              }}
              title={
                m === "hermes"
                  ? "Lo que Hermes tiene conectado (proveedores, canales, MCP)"
                  : "Todas las conexiones de tu máquina (más allá de Hermes)"
              }
            >
              {m}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ConnectionLogo({ slug, name, color }: { slug: string; name: string; color: string }) {
  const key = slug.toLowerCase();
  const local = HERMES_LOCAL_LOGOS[key];
  const [fallback, setFallback] = useState(false);
  // 1. PNG/SVG local → render garantizado
  if (local && !fallback) {
    return (
      <img
        src={local}
        alt={name}
        className="shrink-0 object-contain"
        style={{ width: 18, height: 18 }}
        loading="lazy"
        onError={() => setFallback(true)}
      />
    );
  }
  // 2. Simple Icons (solo slugs verificados)
  if (SIMPLE_ICON_SLUGS.has(key) && !fallback) {
    return (
      <img
        src={`https://cdn.simpleicons.org/${key}/${color}`}
        alt={name}
        className="shrink-0 object-contain"
        style={{ width: 18, height: 18 }}
        loading="lazy"
        onError={() => setFallback(true)}
      />
    );
  }
  // 3. Inicial-letra en cuadrado tintado — nunca roto, siempre on-brand.
  const bg = fallbackBgFromSlug(key);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center font-mono"
      style={{
        width: 18,
        height: 18,
        background: `${bg}33`,
        color: bg,
        fontSize: 10,
        fontWeight: 600,
        border: `1px solid ${bg}66`,
      }}
      aria-label={name}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Status bar — los "live stats" reales de la página: 4 cards instrumento
// (Agente / Modelo / Memoria / Actividad) en fila sobre el chat.
// ────────────────────────────────────────────────────────────────────────────

function HermesStatusBar({ status }: { status: HermesStatus }) {
  return (
    <section className="mb-8 grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-4">
      <VersionCard status={status} />
      <ModelCard status={status} />
      <MemoryCard />
      <ActivityCard />
    </section>
  );
}

function CardShell({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="j-card-corner relative overflow-hidden rounded-[10px] border px-4 py-2.5 backdrop-blur-[3px]"
      style={{
        borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
        background: "var(--hud-panel)",
        // Son indicadores, no el foco — no aplastar el chat con altura extra.
        minHeight: 70,
      }}
    >
      {/* Patrón de grid sutil compartido para que lean como un set */}
      <svg
        aria-hidden
        className="absolute inset-0 h-full w-full opacity-[0.05]"
        preserveAspectRatio="none"
        viewBox="0 0 600 200"
      >
        <defs>
          <pattern id="hermes-card-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M32 0H0V32" fill="none" stroke={J.cream} strokeWidth="0.5" />
          </pattern>
        </defs>
        <rect width="600" height="200" fill="url(#hermes-card-grid)" />
      </svg>
      <div className="relative flex h-full items-center gap-3">{children}</div>
    </div>
  );
}

function VersionCard({ status }: { status: HermesStatus }) {
  // Parse en cascada: semver estricto → dotted loose → primer token → "—".
  // GATE DE HONESTIDAD: jamás mostramos un número de versión que no hayamos
  // leído del binario; si nada parsea, "—" honesto (el agente SÍ está
  // detectado, solo que su output de versión no parseó limpio).
  const raw = status.version?.trim() ?? "";
  const semverMatch = raw.match(/v?(\d+\.\d+\.\d+)/);
  const looseMatch = !semverMatch ? raw.match(/v?(\d+(?:\.\d+)+)/) : null;
  const firstToken = !semverMatch && !looseMatch && raw ? raw.split(/\s+/)[0] : null;
  const versionNumber = semverMatch
    ? `v${semverMatch[1]}`
    : looseMatch
      ? `v${looseMatch[1]}`
      : firstToken || "—";
  const releaseDate = status.version?.match(/\(([^)]+)\)/)?.[1] ?? null;
  // CTA de update solo con evidencia real de build stale (>14 días desde
  // un releaseDate parseable) — sin fecha no se afirma nada.
  const updateAvailable = (() => {
    if (!releaseDate) return false;
    const t = new Date(releaseDate).getTime();
    if (Number.isNaN(t)) return false;
    return Date.now() - t > 14 * 86_400_000;
  })();
  const [copied, setCopied] = useState(false);
  function copyUpdate() {
    void copyToClipboard("hermes update").then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }
  return (
    <CardShell>
      <div className="min-w-0 flex-1">
        <div className="mb-1 font-mono text-[9px] uppercase tracking-[0.22em] text-muted-foreground">
          Agente
        </div>
        <div
          className="mb-2 font-display text-2xl leading-none font-bold tabular-nums text-foreground"
          style={{
            textShadow: status.needsSetup ? undefined : "0 0 14px rgba(54, 217, 138, 0.25)",
          }}
        >
          {versionNumber}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {status.needsSetup ? (
            <span
              className="inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[10px]"
              style={{
                borderColor: "rgba(239, 159, 39, 0.55)",
                color: WARN,
                background: "rgba(239, 159, 39, 0.08)",
              }}
            >
              <AlertTriangle className="h-3 w-3" />
              CONFIGURAR
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[10px]"
              style={{
                borderColor: "rgba(54, 217, 138, 0.55)",
                color: OK,
                background: "rgba(54, 217, 138, 0.08)",
              }}
            >
              <span
                className="inline-block rounded-full"
                style={{
                  width: 6,
                  height: 6,
                  background: OK,
                  boxShadow: "0 0 6px rgba(54, 217, 138, 0.8)",
                }}
              />
              EN LÍNEA
            </span>
          )}
          {releaseDate && (
            <span className="truncate font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              {releaseDate}
            </span>
          )}
        </div>
      </div>
      {updateAvailable && (
        <button
          type="button"
          onClick={copyUpdate}
          className="absolute top-3 right-3 inline-flex items-center gap-1 border px-2 py-1 font-mono text-[9.5px] uppercase tracking-[0.22em] transition-colors"
          style={{
            background: copied ? HERMES : HERMES_SOFT,
            color: copied ? "#0a0a0a" : HERMES,
            borderColor: HERMES,
            boxShadow: copied ? `0 0 12px ${HERMES_GLOW}` : undefined,
          }}
          title="Copia `hermes update` al portapapeles"
        >
          {copied ? (
            <>✓ Copiado</>
          ) : (
            <>
              <ArrowUp className="h-3 w-3" />
              Actualizar
            </>
          )}
        </button>
      )}
    </CardShell>
  );
}

function ModelCard({ status }: { status: HermesStatus }) {
  // Strip de providers: el activo va grande con logo; el resto en fila —
  // conectados a color con dot verde, no conectados desaturados con tooltip.
  const { data: conns } = useHermesConnections();
  const connectedProviders = new Set(
    (conns?.connections ?? [])
      .filter((c) => c.kind === "provider")
      .map((c) => c.name.toLowerCase()),
  );
  const activeProvider = (status.provider ?? "").toLowerCase();
  const openrouterConnected =
    connectedProviders.has("openrouter") || activeProvider === "openrouter";

  const PROVIDERS: Array<{ key: string; label: string }> = [
    { key: "anthropic", label: "Claude" },
    { key: "openai-codex", label: "Codex" },
    { key: "openai", label: "GPT-5" },
    { key: "googlegemini", label: "Gemini" },
    { key: "openrouter", label: "OpenRouter" },
  ];

  function isConnected(key: string): boolean {
    if (key === "openai-codex" && activeProvider === "openai-codex") return true;
    if (key === activeProvider) return true;
    if (connectedProviders.has(key)) return true;
    // OpenRouter "desbloquea" las familias long-tail: técnicamente sí —
    // van proxied a través de OpenRouter con un solo auth.
    if (openrouterConnected && (key === "googlegemini" || key === "openai")) {
      return true;
    }
    return false;
  }

  return (
    <CardShell>
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <div className="font-mono text-[9px] uppercase tracking-[0.22em] text-muted-foreground">
          Modelo activo
          {/* El ↗ al dashboard de Hermes (:9119) se quitó a propósito —
              fallaba si ese server no corría. NO reintroducir. */}
        </div>

        <div className="flex items-center gap-3">
          <div
            className="inline-flex shrink-0 items-center justify-center border"
            style={{
              width: 44,
              height: 44,
              borderColor: "var(--gold)",
              background: "rgba(240, 236, 224, 0.06)",
              boxShadow: `0 0 12px ${HERMES_SOFT}`,
            }}
            title={`${activeProvider} · activo`}
          >
            <ProviderLogoChip provider={activeProvider} size={26} />
          </div>
          <div className="min-w-0 flex-1">
            <div
              className="truncate font-display leading-tight font-bold text-foreground"
              style={{ fontSize: 15, letterSpacing: "0.02em" }}
            >
              {/* "sin modelo" honesto cuando defaultModel es null */}
              {status.defaultModel ?? "sin modelo"}
            </div>
            <div className="truncate font-mono text-[9.5px] uppercase tracking-[0.22em] text-muted-foreground">
              via {activeProvider || "—"}
            </div>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5 border-t pt-1.5"
          style={{ borderColor: "var(--line)" }}
        >
          {PROVIDERS.filter((p) => p.key !== activeProvider).map((p) => {
            const connected = isConnected(p.key);
            return (
              <span
                key={p.key}
                className="inline-flex items-center gap-1.5 border px-2 py-1 transition-all"
                style={{
                  borderColor: connected
                    ? "color-mix(in oklab, var(--gold) 35%, transparent)"
                    : "var(--line)",
                  background: "rgba(5,5,5,0.3)",
                  filter: connected ? "none" : "saturate(0) brightness(0.65)",
                  opacity: connected ? 1 : 0.55,
                }}
                title={connected ? `${p.label} · conectado` : `${p.label} · no conectado`}
              >
                <ProviderLogoChip provider={p.key} size={16} />
                <span
                  className="font-mono text-[10px] uppercase tracking-[0.18em]"
                  style={{
                    color: connected ? "var(--foreground)" : "var(--muted-foreground)",
                  }}
                >
                  {p.label}
                </span>
                <span
                  className="inline-block shrink-0 rounded-full"
                  style={{
                    width: 5,
                    height: 5,
                    background: connected ? OK : "rgba(240, 236, 224, 0.25)",
                    boxShadow: connected ? "0 0 5px rgba(54, 217, 138, 0.7)" : undefined,
                  }}
                />
              </span>
            );
          })}
        </div>
      </div>
    </CardShell>
  );
}

function MemoryCard() {
  const { data } = useHermesMemory();
  // Un solo número + una barra (decisión iter: nada de micro-rings). El
  // cálculo sale de chars reales; con data ausente muestra 0/0 y 0%.
  const userChars = data?.user?.charCount ?? 0;
  const userLimit = data?.user?.charLimit ?? 0;
  const memChars = data?.memory?.charCount ?? 0;
  const memLimit = data?.memory?.charLimit ?? 0;
  const totalUsed = userChars + memChars;
  const totalLimit = userLimit + memLimit;
  // pct=0 si límite 0 — sin división por cero, sin número inventado.
  const pct = totalLimit > 0 ? Math.min(100, Math.round((totalUsed / totalLimit) * 100)) : 0;
  function fmt(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
    return `${n}`;
  }
  return (
    <CardShell>
      <div className="min-w-0 flex-1">
        <div className="mb-1 font-mono text-[9px] uppercase tracking-[0.22em] text-muted-foreground">
          Memoria
        </div>
        <div className="mb-1.5 flex items-baseline gap-1.5">
          <div
            className="font-display text-2xl leading-none font-bold tabular-nums text-foreground"
            style={{ textShadow: "0 0 14px rgba(90, 166, 239, 0.25)" }}
          >
            {fmt(totalUsed)}
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            / {fmt(totalLimit)} chars
          </span>
        </div>
        {/* Barra de capacidad azul→verde con glow */}
        <div
          className="relative w-full overflow-hidden rounded-[3px]"
          style={{ height: 5, background: "rgba(240, 236, 224, 0.08)" }}
        >
          <div
            className="absolute inset-y-0 left-0"
            style={{
              width: `${pct}%`,
              background: `linear-gradient(90deg, ${J.blue} 0%, ${J.green} ${Math.min(100, pct + 20)}%)`,
              boxShadow: "0 0 8px rgba(90, 166, 239, 0.5)",
            }}
          />
        </div>
        <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.22em] text-muted-foreground">
          {pct}% lleno · ~/.hermes/memories
        </div>
      </div>
      {/* El ↗ al dashboard :9119 se quitó — solo corre con `hermes
          dashboard`, así que el link fallaba casi siempre. NO reintroducir. */}
    </CardShell>
  );
}

// Fecha de una sesión, robusta: prioriza startedAt / lastUpdated (ISO), y si
// no parsean, deriva del id con prefijo YYYYMMDD (ej. "20260531_171559_…").
// Sin esto, sesiones sin timestamps caían a new Date(0)=1970 y daban el
// "0 esta semana / 1 total" inconsistente — bugfix documentado, conservar.
function sessionTimeMs(s: {
  startedAt?: string | null;
  lastUpdated?: string | null;
  id?: string;
}): number {
  for (const v of [s.startedAt, s.lastUpdated]) {
    if (v) {
      const t = new Date(v).getTime();
      if (!Number.isNaN(t)) return t;
    }
  }
  const m = String(s.id ?? "").match(/(\d{4})(\d{2})(\d{2})/);
  if (m) {
    const t = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00`).getTime();
    if (!Number.isNaN(t)) return t;
  }
  return NaN;
}

function ActivityCard() {
  const { data } = useHermesSessions();
  const sessions = data?.sessions ?? [];
  const total = sessions.length;

  // Bar chart de 7 días a partir de timestamps reales de sesión.
  const buckets = (() => {
    const now = new Date();
    const days: Array<{ label: string; count: number; isToday: boolean }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      d.setHours(0, 0, 0, 0);
      const start = d.getTime();
      const end = start + 86_400_000;
      const count = sessions.filter((s) => {
        const t = sessionTimeMs(s);
        return !Number.isNaN(t) && t >= start && t < end;
      }).length;
      days.push({
        label: d.toLocaleDateString("es", { weekday: "narrow" }),
        count,
        isToday: i === 0,
      });
    }
    return days;
  })();
  const maxCount = Math.max(1, ...buckets.map((b) => b.count));
  const totalThisWeek = buckets.reduce((a, b) => a + b.count, 0);

  return (
    <CardShell>
      <div className="shrink-0">
        <div
          className="font-display text-2xl leading-none font-bold tabular-nums"
          style={{ color: HERMES, textShadow: `0 0 18px ${HERMES_GLOW}` }}
        >
          {totalThisWeek}
        </div>
        <div className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.22em] text-muted-foreground">
          esta semana
        </div>
      </div>

      {/* Bar chart compacto de 7 días. Los días sin datos llevan barra gris
          mínima de 6% — es señal visual de "cero", no un dato inventado. */}
      <div className="flex h-9 flex-1 items-end justify-between gap-1">
        {buckets.map((b, i) => {
          const h = (b.count / maxCount) * 100;
          const hasData = b.count > 0;
          const intensity = b.count / maxCount;
          return (
            <div key={i} className="flex h-full flex-1 flex-col items-center gap-0.5">
              <div className="flex w-full flex-1 items-end">
                <div
                  className="w-full"
                  style={{
                    height: `${Math.max(6, h)}%`,
                    background: hasData
                      ? `linear-gradient(180deg, ${J.cream} 0%, ${J.gold} ${Math.max(30, 100 - intensity * 60)}%, ${J.orange} 100%)`
                      : "rgba(240, 236, 224, 0.14)",
                    boxShadow: hasData
                      ? `0 0 ${6 + intensity * 10}px rgba(245, 179, 1, ${0.2 + intensity * 0.3})`
                      : undefined,
                    border: b.isToday ? `1px solid ${HERMES}` : undefined,
                  }}
                  title={`${b.count} sesi${b.count === 1 ? "ón" : "ones"}`}
                />
              </div>
              <span
                className="font-mono text-[8px] leading-none uppercase"
                style={{
                  color: b.isToday ? "var(--foreground)" : "var(--muted-foreground)",
                  fontWeight: b.isToday ? 700 : 400,
                }}
              >
                {b.label}
              </span>
            </div>
          );
        })}
      </div>
      <div className="shrink-0 text-right font-mono text-[9px] uppercase tracking-[0.22em] text-muted-foreground">
        {total} total
        <br />
        en disco
      </div>
    </CardShell>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Chat — pieza central de la página
// ────────────────────────────────────────────────────────────────────────────

interface ChatMessage {
  id: string;
  role: "user" | "hermes";
  content: string;
  timestamp: number;
}

function HermesChat({ status }: { status: HermesStatus }) {
  // Gate completo: sin API key de provider NO hay chat. El setup vive en la
  // terminal a propósito — `hermes setup` ya es un gran wizard; no lo
  // reimplementamos en el browser, solo guiamos al usuario hacia él.
  if (status.needsSetup) {
    return (
      <RunInTerminalCard
        title="Un paso más — corre hermes setup."
        body={
          <>
            Hermes está instalado y configurado para usar{" "}
            <span className="text-gold-hi">{status.defaultModel}</span> — pero todavía no tiene una
            API key del proveedor. La forma más rápida de cablearlo es el wizard canónico: te lleva
            paso a paso por providers, OAuth, modelos, gateways y tools.
          </>
        }
        command="hermes setup"
        hint="Cuando termines, recarga esta página — el chat aparecerá aquí."
      />
    );
  }
  return <HermesChatActive status={status} />;
}

function HermesChatActive({ status }: { status: HermesStatus }) {
  const demo = useDemoMode();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  // Attachments de imagen — se suben a ~/.hermes/image_cache/ y el path
  // absoluto se prependea al prompt para que el modelo con visión de Hermes
  // (y su tool de file-read) los levante.
  type Attachment = { path: string; name: string; preview: string };
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Id de sesión activa — null en "chat nuevo". Con valor, los sends
  // siguientes pasan sessionId → --resume para que Hermes cargue contexto.
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [loadingSession, setLoadingSession] = useState(false);

  // Textarea auto-grow hasta ~8 líneas — drafts largos quedan visibles.
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "0px";
    const next = Math.min(ta.scrollHeight, 192);
    ta.style.height = `${next}px`;
  }, [input]);

  async function uploadImage(file: File): Promise<Attachment | null> {
    if (!file.type.startsWith("image/")) return null;
    setUploading(true);
    try {
      const t = await fetch("/__token").then((r) => r.json());
      const res = await fetch("/__hermes_image_upload", {
        method: "POST",
        headers: {
          "Content-Type": file.type,
          // Nombre legacy del fork — el middleware de vite.config.ts lo
          // espera tal cual; NO renombrar.
          "X-Claude-OS-Token": t.token,
        },
        body: file,
      });
      if (!res.ok) throw new Error(`upload failed: ${res.status}`);
      const j = (await res.json()) as { path: string };
      const preview = await new Promise<string>((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result ?? ""));
        r.readAsDataURL(file);
      });
      return { path: j.path, name: file.name, preview };
    } catch {
      return null;
    } finally {
      setUploading(false);
    }
  }

  async function handleFiles(files: FileList | File[] | null) {
    if (!files) return;
    const arr = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (arr.length === 0) return;
    const uploaded = await Promise.all(arr.map(uploadImage));
    setAttachments((prev) => [...prev, ...(uploaded.filter(Boolean) as Attachment[])]);
  }

  // Sidebar de historial expandido por default; el estado persiste. SSR-safe:
  // default en el primer render, valor guardado post-mount.
  const [sidebarExpanded, setSidebarExpandedState] = useState(true);
  useEffect(() => {
    try {
      const v = window.localStorage.getItem("motor-agentico.hermes.sidebar-expanded");
      if (v !== null) setSidebarExpandedState(v === "true");
    } catch {
      /* ignorar */
    }
  }, []);
  function toggleSidebarExpanded() {
    setSidebarExpandedState((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("motor-agentico.hermes.sidebar-expanded", String(next));
      } catch {
        /* ignorar */
      }
      return next;
    });
  }

  // Altura redimensionable por el usuario (drag del borde inferior),
  // persistida. SSR-safe: 480 en el primer render, valor guardado en effect.
  const [chatHeight, setChatHeight] = useState(480);
  useEffect(() => {
    try {
      const v = Number(window.localStorage.getItem("motor-agentico.hermes.chat-height") || "");
      if (Number.isFinite(v) && v >= 200 && v <= 1600) setChatHeight(v);
    } catch {
      /* ignorar */
    }
  }, []);
  // Refs para el drag — leemos altura + Y inicial en pointerdown para que
  // la matemática del drag no pelee con el batching de React.
  const resizeStateRef = useRef<{ startY: number; startH: number } | null>(null);
  function handleResizeStart(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    (e.target as HTMLDivElement).setPointerCapture?.(e.pointerId);
    resizeStateRef.current = { startY: e.clientY, startH: chatHeight };
    const onMove = (ev: PointerEvent) => {
      const s = resizeStateRef.current;
      if (!s) return;
      const next = Math.max(
        200,
        Math.min(window.innerHeight * 0.85, s.startH + (ev.clientY - s.startY)),
      );
      setChatHeight(next);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      resizeStateRef.current = null;
      try {
        window.localStorage.setItem(
          "motor-agentico.hermes.chat-height",
          String(Math.round(chatHeight)),
        );
      } catch {
        /* localStorage puede estar deshabilitado */
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }
  // Segunda vía de persistencia (debounced): el onUp de arriba guarda desde
  // un closure stale, y además cubre soltar el mouse fuera de la ventana.
  // Conservar ambas — es el fix documentado del bug del closure.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const id = setTimeout(() => {
      try {
        window.localStorage.setItem(
          "motor-agentico.hermes.chat-height",
          String(Math.round(chatHeight)),
        );
      } catch {
        /* ignorar */
      }
    }, 400);
    return () => clearTimeout(id);
  }, [chatHeight]);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const hasMessages = messages.length > 0;
  const queryClient = useQueryClient();

  async function loadSession(sessionId: string) {
    if (sending || loadingSession) return;
    setLoadingSession(true);
    try {
      // Modo demo: sintetiza una conversación corta de 4 turnos desde el
      // firstUserMessage — el flow click-carga-el-thread funciona en
      // screen-recordings sin backend real en ~/.hermes/.
      if (demo) {
        const ds = DEMO_SESSIONS.find((s) => s.id === sessionId);
        if (ds) {
          setActiveSessionId(sessionId);
          setMessages([
            {
              id: `${sessionId}-0`,
              role: "user" as const,
              content: ds.firstUserMessage ?? "",
              timestamp: new Date(ds.startedAt ?? Date.now()).getTime(),
            },
            {
              id: `${sessionId}-1`,
              role: "hermes" as const,
              content:
                "Voy con eso. Estoy levantando contexto de sesiones anteriores y de tus preferencias en SOUL.md — dame un momento para dimensionarlo bien antes de empezar el borrador.",
              timestamp: new Date(ds.startedAt ?? Date.now()).getTime() + 4_000,
            },
            {
              id: `${sessionId}-2`,
              role: "user" as const,
              content: "perfecto, tómate tu tiempo",
              timestamp: new Date(ds.startedAt ?? Date.now()).getTime() + 30_000,
            },
            {
              id: `${sessionId}-3`,
              role: "hermes" as const,
              content:
                "Esto es lo que armé. Usé la persona labyrinth para la pasada estructural y mantuve el tono ajustado como prefieres. ¿Lo empujo más o seguimos con lo próximo?",
              timestamp: new Date(ds.startedAt ?? Date.now()).getTime() + 90_000,
            },
          ]);
        }
        return;
      }
      const res = await fetch(`/__hermes_session?id=${encodeURIComponent(sessionId)}`);
      if (!res.ok) throw new Error(`status ${res.status}`);
      const j = (await res.json()) as {
        sessionId: string;
        messages: Array<{ role: string; content: string; ts: string | null }>;
      };
      setActiveSessionId(j.sessionId);
      setMessages(
        j.messages
          .filter((m) => m.role === "user" || m.role === "assistant")
          .map((m, i) => ({
            id: `${j.sessionId}-${i}`,
            role: m.role === "assistant" ? ("hermes" as const) : ("user" as const),
            content: m.content,
            timestamp: m.ts ? new Date(m.ts).getTime() : Date.now(),
          })),
      );
    } catch {
      /* falla en silencio a propósito — el click igual dio feedback visual */
    } finally {
      setLoadingSession(false);
    }
  }

  function startNewChat() {
    if (sending) return;
    setActiveSessionId(null);
    setMessages([]);
    setInput("");
  }

  useEffect(() => {
    if (scrollerRef.current) {
      scrollerRef.current.scrollTop = scrollerRef.current.scrollHeight;
    }
  }, [messages]);

  async function handleSend() {
    const text = input.trim();
    // Se permite enviar solo con imágenes, sin texto ("¿qué hay acá?")
    if ((!text && attachments.length === 0) || sending) return;
    setInput("");
    setSending(true);

    // Prefijo con referencias de imagen para que Hermes las lea de disco
    // (image_input_mode: auto en config.yaml levanta los paths).
    const imagePrefix =
      attachments.length > 0
        ? attachments.map((a) => `[Image: ${a.path}]`).join("\n") + "\n\n"
        : "";
    const promptForServer = `${imagePrefix}${text}`.trim();
    // El chat visible muestra el texto del usuario + conteo de adjuntos
    // (el path absoluto es ruido para display).
    const displayText =
      attachments.length > 0
        ? `${text}${text ? "\n" : ""}📎 ${attachments.length} imagen${attachments.length === 1 ? "" : "es"} adjunta${attachments.length === 1 ? "" : "s"}`
        : text;
    // Los paths ya quedaron horneados en promptForServer — limpiamos UI ya.
    setAttachments([]);

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: displayText,
      timestamp: Date.now(),
    };
    // El mensaje del usuario entra de inmediato. El placeholder de Hermes se
    // agrega lazy en el primer chunk para que los typing-dots no se solapen.
    const replyId = crypto.randomUUID();
    let hermesAppended = false;
    setMessages((prev) => [...prev, userMsg]);

    // CONTRATO: todo fallo del send se muestra como burbuja ⚠ visible con
    // causa específica — jamás fallar mudo dejando los "···" colgados.
    const showSendError = (content: string) => {
      setMessages((prev) =>
        prev.some((m) => m.id === replyId)
          ? prev.map((m) => (m.id === replyId ? { ...m, content } : m))
          : [...prev, { id: replyId, role: "hermes", content, timestamp: Date.now() }],
      );
    };

    // Token por-run que gatea el endpoint de chat. Con timeout de 10s para
    // que un middleware colgado no deje el chat pegado en los typing dots.
    let token: string | null = null;
    try {
      const tokenController = new AbortController();
      const tokenTimer = setTimeout(() => tokenController.abort(), 10_000);
      try {
        const t = await fetch("/__token", { signal: tokenController.signal });
        if (t.ok) token = (await t.json()).token ?? null;
      } finally {
        clearTimeout(tokenTimer);
      }
    } catch (err: any) {
      if (err?.name === "AbortError") {
        showSendError("⚠ No pudimos conectar con Hermes: el servidor no respondió en 10 segundos.");
        setSending(false);
        return;
      }
      /* endpoint de token no expuesto — el request de abajo dará 403 */
    }

    let response: Response;
    const chatController = new AbortController();
    const chatTimer = setTimeout(() => chatController.abort(), 10_000);
    try {
      response = await fetch("/__hermes_chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "X-Claude-OS-Token": token } : {}),
        },
        // Con sesión activa pasamos el id — el --resume de Hermes levanta
        // los turnos anteriores como contexto.
        body: JSON.stringify(
          activeSessionId
            ? { prompt: promptForServer, sessionId: activeSessionId }
            : { prompt: promptForServer },
        ),
        // El abort SOLO cubre connect + headers — el middleware flushea
        // headers de inmediato, así que una respuesta larga de Hermes nunca
        // dispara este timeout. NO envolver en un timeout global.
        signal: chatController.signal,
      });
    } catch (err: any) {
      showSendError(
        `⚠ No pudimos conectar con Hermes: ${
          err?.name === "AbortError"
            ? "el servidor no respondió en 10 segundos"
            : (err?.message ?? "error desconocido")
        }`,
      );
      setSending(false);
      return;
    } finally {
      clearTimeout(chatTimer);
    }

    if (!response.ok || !response.body) {
      showSendError(`⚠ El chat respondió con error ${response.status}.`);
      setSending(false);
      return;
    }

    // El endpoint streamea eventos formato SSE separados por \n\n:
    //   event: chunk  data: <texto>
    //   event: info   data: <línea de stderr>  (ignorado por ahora)
    //   event: done   data: ok
    //   event: error  data: <mensaje>
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let accumulated = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split("\n\n");
      buffer = events.pop() ?? "";

      for (const evt of events) {
        const lines = evt.split("\n");
        let eventName = "chunk";
        const dataLines: string[] = [];
        for (const line of lines) {
          if (line.startsWith("event: ")) eventName = line.slice(7).trim();
          else if (line.startsWith("data: ")) dataLines.push(line.slice(6));
        }
        const data = dataLines.join("\n");
        if (eventName === "chunk" && data.length > 0) {
          accumulated += data + "\n";
          if (!hermesAppended) {
            hermesAppended = true;
            setMessages((prev) => [
              ...prev,
              {
                id: replyId,
                role: "hermes",
                content: accumulated.trimEnd(),
                timestamp: Date.now(),
              },
            ]);
          } else {
            setMessages((prev) =>
              prev.map((m) => (m.id === replyId ? { ...m, content: accumulated.trimEnd() } : m)),
            );
          }
        } else if (eventName === "error") {
          if (!hermesAppended) {
            hermesAppended = true;
            setMessages((prev) => [
              ...prev,
              { id: replyId, role: "hermes", content: `⚠ ${data}`, timestamp: Date.now() },
            ]);
          } else {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === replyId ? { ...m, content: (accumulated || "") + `\n\n⚠ ${data}` } : m,
              ),
            );
          }
        } else if (eventName === "done") {
          // Estado final ya seteado por los chunks; solo salir.
        }
      }
    }
    setSending(false);
    // Hermes acaba de escribir una sesión nueva (o extendió la reanudada) —
    // invalidamos la lista para que el sidebar la refleje al instante.
    void queryClient.invalidateQueries({ queryKey: ["hermes-sessions"] });
  }

  return (
    <section className="relative mb-10">
      <div
        className="relative flex rounded-[10px] border backdrop-blur-[3px]"
        style={{
          borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
          background: "var(--hud-panel)",
          // Altura redimensionable — ver handleResizeStart; persiste.
          height: chatHeight,
          width: "100%",
        }}
      >
        <StageCorners className="m-1" />
        {/* IZQUIERDA — sidebar de sesiones (lista de threads estilo Telegram) */}
        <ChatSidebar
          activeSessionId={activeSessionId}
          loadSession={loadSession}
          startNewChat={startNewChat}
          loadingSession={loadingSession}
          expanded={sidebarExpanded}
          onToggleExpanded={toggleSidebarExpanded}
        />

        {/* DERECHA — conversación activa */}
        <div
          className="relative flex min-w-0 flex-1 flex-col"
          style={{
            borderLeft: "1px solid var(--line)",
            background: "rgba(255, 255, 255, 0.012)",
          }}
        >
          {/* Header del chat — pill mínima */}
          <div className="relative border-b px-5 py-3" style={{ borderColor: "var(--line)" }}>
            <div className="truncate font-mono text-[11px] uppercase tracking-[0.22em] text-gold-hi">
              {activeSessionId ? `❯ Reanudando · ${activeSessionId.slice(0, 18)}` : "❯ Chat nuevo"}
            </div>
          </div>

          {/* Área de mensajes con scroll */}
          <div
            ref={scrollerRef}
            className="relative flex-1 space-y-4 px-6 py-6"
            // overscroll contain + handler de wheel: bypass del scroll-latch
            // de Chrome cuando la rueda toca el borde del scroller anidado.
            style={{
              overflowY: hasMessages || sending ? "auto" : "visible",
              overscrollBehaviorY: "contain",
            }}
            onWheel={forwardWheelAtBoundary}
          >
            {loadingSession && (
              <div className="flex h-full items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-gold" />
              </div>
            )}
            {!loadingSession && !hasMessages && <ChatEmptyState />}
            {!loadingSession && messages.map((m) => <ChatBubble key={m.id} message={m} />)}
            {sending && <ChatTyping />}
          </div>

          {/* Zona de input — textarea auto-grow + attachments de imagen
              (click en el clip, drag-drop sobre la zona, o paste). */}
          <div
            className="relative border-t p-3"
            style={{ borderColor: "var(--line)" }}
            onDragOver={(e) => {
              if (Array.from(e.dataTransfer.types).includes("Files")) {
                e.preventDefault();
              }
            }}
            onDrop={(e) => {
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                e.preventDefault();
                void handleFiles(e.dataTransfer.files);
              }
            }}
          >
            {attachments.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {attachments.map((a, i) => (
                  <div
                    key={a.path}
                    className="group relative border"
                    style={{
                      width: 56,
                      height: 56,
                      borderColor: "var(--line)",
                      background: "rgba(5,5,5,0.4)",
                    }}
                    title={a.name}
                  >
                    <img src={a.preview} alt={a.name} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
                      className="absolute -top-1.5 -right-1.5 inline-flex items-center justify-center font-mono text-[10px] text-foreground transition-colors"
                      style={{
                        width: 16,
                        height: 16,
                        background: "#0a0a0a",
                        border: "1px solid var(--line)",
                      }}
                      title="Quitar"
                    >
                      ×
                    </button>
                  </div>
                ))}
                {uploading && (
                  <div
                    className="flex items-center justify-center border"
                    style={{
                      width: 56,
                      height: 56,
                      borderColor: "var(--line)",
                      background: "rgba(5,5,5,0.4)",
                    }}
                  >
                    <Loader2 className="h-4 w-4 animate-spin text-gold" />
                  </div>
                )}
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = "";
              }}
            />
            {/* Quick-prompts — visibles solo en estado vacío de chat nuevo.
                Apuntan a flows típicos del operador: review diario, puente
                a Claude Code, recall de memoria, inteligencia de costo. */}
            {!input.trim() && attachments.length === 0 && !activeSessionId && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 font-mono text-[9.5px] uppercase tracking-[0.22em] text-muted-foreground">
                  Empieza con
                </span>
                {[
                  "¿Qué hice en las últimas 24h?",
                  "Lee mi última sesión de Claude Code",
                  "¿Qué skill debería usar ahora?",
                  "Recuérdame mis prioridades de la semana",
                  "Analiza mi gasto en IA este mes",
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => {
                      setInput(prompt);
                      requestAnimationFrame(() => textareaRef.current?.focus());
                    }}
                    className="inline-flex items-center border px-2.5 py-1 font-sans text-[11.5px] text-muted-foreground transition-colors hover:border-gold hover:text-foreground"
                    style={{
                      background: "rgba(5,5,5,0.3)",
                      borderColor: "var(--line)",
                    }}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}
            {/* Tres pills de igual altura: clip cuadrado a la izquierda,
                textarea al centro, Enviar a la derecha (items-stretch).
                flex-wrap + min-width del textarea: en 375px Enviar baja a su
                propia fila en vez de salirse del viewport (overflow-hidden). */}
            <div className="flex flex-wrap items-stretch gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="inline-flex shrink-0 items-center justify-center self-stretch border text-muted-foreground transition-colors hover:border-gold hover:text-foreground disabled:opacity-30"
                style={{
                  width: 48,
                  background: "rgba(5,5,5,0.35)",
                  borderColor: "var(--line)",
                }}
                title="Adjuntar imagen (o arrastrar / pegar)"
              >
                <Paperclip className="h-4 w-4" />
              </button>
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                onPaste={(e) => {
                  const items = e.clipboardData?.items;
                  if (!items) return;
                  const files: File[] = [];
                  for (let i = 0; i < items.length; i++) {
                    const it = items[i];
                    if (it.type.startsWith("image/")) {
                      const f = it.getAsFile();
                      if (f) files.push(f);
                    }
                  }
                  if (files.length > 0) {
                    e.preventDefault();
                    void handleFiles(files);
                  }
                }}
                placeholder={
                  activeSessionId
                    ? "Continúa esta conversación… (arrastra o pega una imagen)"
                    : "Pregúntale lo que sea a Hermes… (arrastra o pega una imagen)"
                }
                rows={3}
                className="flex-1 resize-none px-4 py-3 font-mono text-[13px] text-foreground focus:outline-none"
                style={{
                  background: "rgba(5,5,5,0.35)",
                  border: "1px solid var(--line)",
                  minWidth: 180,
                  minHeight: 64,
                  maxHeight: 192,
                  lineHeight: "1.45",
                }}
                onFocus={(e) => (e.currentTarget.style.borderColor = J.gold)}
                onBlur={(e) => (e.currentTarget.style.borderColor = "var(--line)")}
              />
              <button
                onClick={() => void handleSend()}
                disabled={(!input.trim() && attachments.length === 0) || sending}
                className="ml-auto inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 self-stretch border px-5 py-2 font-mono text-[12px] uppercase tracking-[0.18em] transition-all disabled:cursor-not-allowed disabled:opacity-30"
                style={{
                  background: "var(--gold)",
                  color: "#0a0a0a",
                  borderColor: "var(--gold)",
                }}
              >
                <Send className="h-4 w-4" />
                Enviar
              </button>
            </div>
            {!status.configured && (
              <div
                className="mt-2 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider"
                style={{ color: WARN }}
              >
                <AlertTriangle className="h-3 w-3" />
                Sin config.yaml — corre `hermes setup` primero.
              </div>
            )}
          </div>
        </div>
      </div>
      {/* Handle de drag-to-resize — strip de 12px bajo el panel. Cursor
          ns-resize para que la affordance sea obvia; persiste la altura. */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Redimensionar chat"
        onPointerDown={handleResizeStart}
        className="group flex cursor-ns-resize items-center justify-center select-none"
        style={{
          height: 12,
          // Margen negativo mete el hit-area en el borde inferior del chat
          // para que no quede una línea de aire en la página.
          marginTop: -1,
          touchAction: "none",
        }}
      >
        <div
          className="transition-colors group-hover:bg-gold"
          style={{ width: 44, height: 3, background: "var(--line)" }}
        />
      </div>
    </section>
  );
}

function ChatSidebar({
  activeSessionId,
  loadSession,
  startNewChat,
  loadingSession,
  expanded,
  onToggleExpanded,
}: {
  activeSessionId: string | null;
  loadSession: (id: string) => void;
  startNewChat: () => void;
  loadingSession: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
}) {
  const { data } = useHermesSessions();
  const sessions = data?.sessions ?? [];

  // Dos modos de render:
  //   colapsado → rail de 56px con botón "+" y un avatar Pantheon por
  //               sesión (perfil si existe, hash estable del id si no).
  //   expandido → lista completa 240/288px con SessionPill (default).
  // En <md la lista expandida (240px) aplastaba el chat en 375px (textarea
  // de 34px, Enviar fuera de pantalla) — el móvil SIEMPRE ve el rail de
  // 56px; la lista expandida queda md+ (CSS puro, SSR-safe).
  const collapsedRail = (visibility: string, showToggle: boolean) => (
    <div className={`${visibility} w-14 shrink-0 flex-col`}>
      <div
        className="flex flex-col items-center gap-2 border-b py-3"
        style={{ borderColor: "var(--line)" }}
      >
        {showToggle && (
          <button
            type="button"
            onClick={onToggleExpanded}
            className="inline-flex h-7 w-8 items-center justify-center font-mono text-[12px] text-muted-foreground transition-colors hover:text-foreground"
            title="Expandir historial"
          >
            ❯❯
          </button>
        )}
        <button
          type="button"
          onClick={startNewChat}
          disabled={loadingSession}
          className="inline-flex h-9 w-9 items-center justify-center border font-mono text-[16px] transition-colors disabled:opacity-30"
          style={{
            background: !activeSessionId ? "var(--gold)" : "transparent",
            color: !activeSessionId ? "#0a0a0a" : "var(--gold)",
            borderColor: "var(--gold)",
          }}
          title="Nuevo chat"
        >
          +
        </button>
      </div>
      {/* Lista compacta — avatar Pantheon determinista por sesión + glyph
            de plataforma en la esquina SOLO si no-CLI (CLI es el default
            implícito; saturar cada avatar con "❯" se veía mal). */}
      <div
        className="flex flex-1 flex-col items-center gap-1.5 overflow-y-auto py-2"
        onWheel={forwardWheelAtBoundary}
      >
        {sessions.slice(0, 30).map((s) => {
          const isActive = activeSessionId === s.id;
          const profileSrc = avatarForProfile(s.profile);
          const avatarSrc = profileSrc ?? avatarForSessionId(s.id);
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => loadSession(s.id)}
              disabled={loadingSession}
              title={s.firstUserMessage || `Sesión ${s.id.slice(0, 8)}`}
              className="relative h-10 w-10 overflow-hidden transition-all disabled:opacity-50"
              style={{
                border: isActive ? `2px solid ${J.gold}` : "1px solid var(--line)",
                boxShadow: isActive ? `0 0 12px ${HERMES_GLOW}` : "none",
                outline: "none",
              }}
            >
              <img
                src={avatarSrc}
                alt=""
                className="h-full w-full object-cover"
                style={{ filter: isActive ? "none" : "saturate(0.7) brightness(0.85)" }}
              />
              {s.platform && s.platform.toLowerCase() !== "cli" && (
                <span
                  className="absolute right-0.5 bottom-0.5 inline-flex items-center justify-center overflow-hidden rounded-full"
                  style={{
                    width: 14,
                    height: 14,
                    background: "#0a0a0a",
                    border: "1px solid var(--line)",
                  }}
                  title={s.platform}
                >
                  <PlatformBadgeIcon platform={s.platform} size={9} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  if (!expanded) return collapsedRail("flex", true);

  return (
    <>
      {collapsedRail("flex md:hidden", false)}
      <div className="hidden w-60 shrink-0 flex-col md:flex lg:w-72">
        {/* Header del sidebar — chevron de colapso + Chat nuevo */}
        <div
          className="flex items-center gap-2 border-b px-3 py-3"
          style={{ borderColor: "var(--line)" }}
        >
          <button
            type="button"
            onClick={onToggleExpanded}
            className="inline-flex h-9 shrink-0 items-center justify-center px-2 font-mono text-[12px] text-muted-foreground transition-colors hover:text-foreground"
            title="Colapsar historial"
          >
            ❮❮
          </button>
          <button
            type="button"
            onClick={startNewChat}
            disabled={loadingSession}
            className="inline-flex flex-1 items-center justify-center gap-2 border px-3 py-2 font-mono text-[11px] uppercase tracking-[0.22em] transition-colors disabled:opacity-30"
            style={{
              background: !activeSessionId ? "var(--gold)" : "transparent",
              color: !activeSessionId ? "#0a0a0a" : "var(--gold)",
              borderColor: "var(--gold)",
            }}
          >
            + Chat nuevo
          </button>
        </div>
        {/* Lista de sesiones */}
        <div className="flex-1 overflow-y-auto" onWheel={forwardWheelAtBoundary}>
          {sessions.length === 0 && (
            <div className="p-4 text-center font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
              Aún sin conversaciones
            </div>
          )}
          {sessions.map((s) => (
            <SessionPill
              key={s.id}
              session={s}
              active={activeSessionId === s.id}
              disabled={loadingSession}
              onSelect={() => loadSession(s.id)}
            />
          ))}
        </div>
      </div>
    </>
  );
}

function SessionPill({
  session,
  active,
  disabled,
  onSelect,
}: {
  session: HermesSession;
  active: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const when = session.lastUpdated || session.startedAt;
  const ago = when
    ? (() => {
        const mins = Math.floor((Date.now() - new Date(when).getTime()) / 60_000);
        if (mins < 1) return "ahora";
        if (mins < 60) return `${mins}m`;
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return `${hrs}h`;
        return `${Math.floor(hrs / 24)}d`;
      })()
    : "—";
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      className="w-full border-b px-3 py-2.5 text-left transition-colors disabled:opacity-50"
      style={{
        background: active ? "rgba(245, 179, 1, 0.08)" : "transparent",
        borderColor: "var(--line)",
      }}
      onMouseEnter={(e) => {
        if (!active) e.currentTarget.style.background = "rgba(240, 236, 224, 0.04)";
      }}
      onMouseLeave={(e) => {
        if (!active) e.currentTarget.style.background = "transparent";
      }}
    >
      <div className="mb-0.5 flex items-center gap-2">
        <PlatformBadge platform={session.platform} />
        <div className="ml-auto font-mono text-[9.5px] uppercase tracking-[0.18em] text-muted-foreground">
          {ago}
        </div>
      </div>
      <div className="line-clamp-2 font-sans text-[12.5px] leading-snug text-foreground">
        {session.firstUserMessage || `Sesión ${session.id.slice(0, 8)}`}
      </div>
      <div className="mt-1 truncate font-mono text-[9.5px] uppercase tracking-[0.18em] text-muted-foreground">
        {session.messageCount} msg · {session.model ?? "—"}
      </div>
    </button>
  );
}

function ChatEmptyState() {
  // El logo pixel HERMES-AGENT vive al centro exacto del panel como
  // identidad de la superficie de conversación. Sin min-height: debe
  // respetar el espacio disponible del padre (si no, empuja el input bar
  // fuera del panel).
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5">
      <img
        src={hermesLogo}
        alt="Hermes Agent"
        className="h-12 object-contain md:h-16 lg:h-20"
        style={{ filter: `drop-shadow(0 0 60px ${HERMES_GLOW})` }}
      />
      <div className="font-mono text-[11px] uppercase tracking-[0.28em] text-muted-foreground">
        ❯ Inicia una conversación
      </div>
    </div>
  );
}

function ChatBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  if (isUser) {
    return (
      <div className="flex items-start justify-end gap-3">
        <div
          className="max-w-[78%] border px-4 py-3 font-sans text-[13.5px] leading-relaxed"
          style={{ background: J.cream, color: "#0a0a0a", borderColor: J.cream }}
        >
          {message.content}
        </div>
        <UserAvatar />
      </div>
    );
  }
  // Mensaje de Hermes — burbuja oscura glass; max-w sin flex-1 para que
  // dimensione a su contenido (mensajes cortos no se estiran).
  return (
    <div className="flex items-start justify-start gap-3">
      <HermesAvatar />
      <div
        className="max-w-[78%] border px-4 py-3 font-sans text-[13.5px] leading-relaxed whitespace-pre-wrap text-foreground"
        style={{
          background: "rgba(10, 10, 10, 0.72)",
          borderColor: "var(--line)",
          backdropFilter: "blur(3px)",
          WebkitBackdropFilter: "blur(3px)",
        }}
      >
        {message.content || <span style={{ opacity: 0.5 }}>…</span>}
      </div>
    </div>
  );
}

// Keys co-owned con el SidebarIdentity/wizard del shell. Acá SOLO LECTURA;
// el listener de storage refleja cambios hechos desde ajustes.
const OPERATOR_AVATAR_KEY = "motor-agentico.avatar.v1";
const OPERATOR_NAME_KEY = "motor-agentico.operator-name.v1";

// Iniciales del operador — mismo patrón que el topbar (hasta 2 palabras).
// Fallback "I" de "Imperial" (Operador Imperial), no una "Y" anglófona.
function operatorInitials(name: string | null): string {
  const trimmed = (name ?? "").trim();
  if (trimmed.length === 0) return "I";
  return trimmed
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

function UserAvatar() {
  // Avatar real del operador (misma fuente que el resto de la app). Si no
  // está seteado, iniciales del nombre del operador — sin inventar identidad.
  // SSR-safe: "I" en el primer render, valor guardado post-mount.
  const [avatar, setAvatar] = useState<string | null>(null);
  const [initials, setInitials] = useState("I");
  useEffect(() => {
    if (typeof window === "undefined") return;
    const readAll = () => {
      try {
        setAvatar(window.localStorage.getItem(OPERATOR_AVATAR_KEY));
        setInitials(operatorInitials(window.localStorage.getItem(OPERATOR_NAME_KEY)));
      } catch {
        /* localStorage deshabilitado */
      }
    };
    readAll();
    const onStorage = (e: StorageEvent) => {
      if (e.key === OPERATOR_AVATAR_KEY || e.key === OPERATOR_NAME_KEY || e.key === null) {
        readAll();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return (
    <div
      className="mt-0.5 shrink-0 overflow-hidden border"
      style={{ width: 44, height: 44, borderColor: "var(--line)" }}
    >
      {avatar ? (
        <img
          src={avatar}
          alt="Tú"
          className="block object-cover"
          style={{ width: "100%", height: "100%" }}
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center font-display text-foreground"
          style={{ background: "rgba(240, 236, 224, 0.06)", fontSize: 20 }}
        >
          {initials}
        </div>
      )}
    </div>
  );
}

function HermesAvatar() {
  // Retrato real de Hermes con anillo sutil + glow de su color de marca.
  return (
    <div
      className="mt-0.5 shrink-0 overflow-hidden border"
      style={{
        width: 44,
        height: 44,
        borderColor: "var(--line)",
        boxShadow: `0 0 18px ${HERMES_SOFT}`,
      }}
    >
      <img
        src={hermesPortrait}
        alt="Hermes"
        className="block object-cover"
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  );
}

function ChatTyping() {
  return (
    <div className="flex items-start justify-start gap-3">
      <HermesAvatar />
      <div
        className="flex items-center gap-1.5 border px-4 py-3"
        style={{
          borderColor: "var(--line)",
          background: "rgba(240, 236, 224, 0.04)",
        }}
      >
        <span className="h-1.5 w-1.5 animate-pulse" style={{ background: J.gold }} />
        <span
          className="h-1.5 w-1.5 animate-pulse"
          style={{ background: J.gold, animationDelay: "0.15s" }}
        />
        <span
          className="h-1.5 w-1.5 animate-pulse"
          style={{ background: J.gold, animationDelay: "0.3s" }}
        />
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Badges de plataforma — Hermes escribe `platform` en cada sesión ("cli",
// "telegram", "discord"…) para distinguir el canal de cada conversación.
// ────────────────────────────────────────────────────────────────────────────
const PLATFORM_BADGES: Record<string, { label: string; slug?: string }> = {
  cli: { label: "CLI" },
  telegram: { label: "Telegram", slug: "telegram" },
  discord: { label: "Discord", slug: "discord" },
  slack: { label: "Slack", slug: "slack" },
  whatsapp: { label: "WhatsApp", slug: "whatsapp" },
  signal: { label: "Signal", slug: "signal" },
  matrix: { label: "Matrix", slug: "matrix" },
  email: { label: "Email", slug: "gmail" },
  bluebubbles: { label: "iMessage", slug: "imessage" },
  webhook: { label: "Webhook" },
};

// Variante icon-only usada como overlay de esquina sobre los avatares del
// rail colapsado.
function PlatformBadgeIcon({ platform, size = 10 }: { platform: string | null; size?: number }) {
  if (!platform) return null;
  const meta = PLATFORM_BADGES[platform.toLowerCase()];
  if (!meta?.slug) {
    return (
      <span
        className="inline-block font-mono text-muted-foreground"
        style={{ width: size, height: size, fontSize: size - 1, lineHeight: 1 }}
      >
        ❯
      </span>
    );
  }
  return (
    <img
      src={`https://cdn.simpleicons.org/${meta.slug}/F0ECE0`}
      alt=""
      className="object-contain"
      style={{ width: size, height: size }}
      onError={(e) => {
        (e.currentTarget as HTMLImageElement).style.display = "none";
      }}
    />
  );
}

function PlatformBadge({ platform }: { platform: string | null }) {
  if (!platform) return null;
  const meta = PLATFORM_BADGES[platform.toLowerCase()] ?? {
    label: platform.toUpperCase(),
  };
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.22em] text-muted-foreground"
      style={{
        borderColor: "var(--line)",
        background: "rgba(240, 236, 224, 0.04)",
      }}
    >
      {meta.slug && (
        <img
          src={`https://cdn.simpleicons.org/${meta.slug}/F0ECE0`}
          alt=""
          className="object-contain"
          style={{ width: 10, height: 10 }}
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
      )}
      {meta.label}
    </span>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Prompts útiles — 6 prompts en tuteo listos para pegar en Hermes.
// Son producto, no placeholder: conservar el texto tal cual.
// ────────────────────────────────────────────────────────────────────────────
const USEFUL_PROMPTS: Array<{ title: string; prompt: string }> = [
  {
    title: "Revisión de memoria",
    prompt:
      "Revisa tu memoria en ~/.hermes/memories y dime qué archivos están viejos, duplicados o sin tipar. Propón una limpieza concreta y, si la apruebo, aplícala.",
  },
  {
    title: "Resumen de la semana",
    prompt:
      "Resume en 5 bullets lo más importante que hicimos esta semana, basándote en tu memoria y tus sesiones recientes. Sé concreto, sin relleno.",
  },
  {
    title: "Cron matutino",
    prompt:
      "Arma un cron que cada mañana a las 8am me mande por Telegram un resumen de mis tareas pendientes y lo que está agendado para el día. Confírmame el cron antes de activarlo.",
  },
  {
    title: "Backup a GitHub",
    prompt:
      "Quiero respaldarte en un repo privado de GitHub para llevarte a cualquier máquina. Dime primero qué necesitas de mí (auth de gh, nombre del repo) y espera mi OK antes de hacer nada.",
  },
  {
    title: "¿Qué sabes de mí?",
    prompt:
      "¿Qué sabes sobre mí y mis proyectos? Responde citando los archivos de memoria de donde sale cada dato, para que pueda verificarlo.",
  },
  {
    title: "Conectar un canal",
    prompt:
      "Quiero invocarte desde Telegram sin abrir la terminal. Guíame paso a paso para conectar el gateway y deja una prueba andando.",
  },
];

function PromptCard({ prompt }: { prompt: { title: string; prompt: string } }) {
  const [copied, setCopied] = useState(false);
  function handleCopy() {
    void copyToClipboard(prompt.prompt).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    });
  }
  return (
    <button
      type="button"
      onClick={handleCopy}
      className="j-card-corner group relative overflow-hidden rounded-[10px] border p-4 text-left transition-all hover:-translate-y-0.5 hover:border-gold hover:shadow-[0_6px_24px_rgba(245,179,1,0.14)]"
      style={{
        borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
        background: "var(--hud-panel)",
      }}
      title="Clic para copiar este prompt"
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ background: HERMES }}
      />
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-display text-[12px] font-bold tracking-[0.06em] uppercase text-foreground">
          {prompt.title}
        </span>
        <span
          className="shrink-0 font-mono text-[9px] uppercase tracking-wider"
          style={{ color: copied ? HERMES : "var(--muted-foreground)" }}
        >
          {copied ? "copiado ✓" : "copiar"}
        </span>
      </div>
      <p className="line-clamp-3 font-sans text-[12px] leading-relaxed text-muted-foreground">
        {prompt.prompt}
      </p>
    </button>
  );
}

function HermesPromptsUtiles() {
  return (
    <section className="mb-10">
      <div className="mb-5 flex items-baseline justify-between gap-3 px-1">
        <div className="eyebrow">Prompts útiles</div>
        <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
          Clic para copiar y pegar en Hermes
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {USEFUL_PROMPTS.map((p) => (
          <PromptCard key={p.title} prompt={p} />
        ))}
      </div>
    </section>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// CLI cheatsheet — los comandos del día a día, categorizados, con copiar.
// Los 24 comandos + hints en tuteo son producto: conservar tal cual.
// ────────────────────────────────────────────────────────────────────────────

interface CliCommand {
  cmd: string;
  hint?: string;
}
interface CliCategory {
  title: string;
  commands: CliCommand[];
}

const CLI_CATEGORIES: CliCategory[] = [
  {
    title: "Uso diario",
    commands: [
      { cmd: "hermes chat", hint: "Abre un chat interactivo con historial" },
      { cmd: 'hermes chat -q "<prompt>"', hint: "Pregunta de una sola vez — sin historial" },
      { cmd: "hermes chat --continue", hint: "Retoma tu sesión más reciente" },
      { cmd: "hermes sessions list", hint: "Todas las conversaciones guardadas" },
    ],
  },
  {
    title: "Config y setup",
    commands: [
      { cmd: "hermes setup", hint: "Vuelve a correr el wizard completo" },
      { cmd: "hermes setup model", hint: "Cambia solo proveedor / modelo" },
      { cmd: "hermes setup gateway", hint: "Conecta Telegram / Discord / Slack" },
      { cmd: "hermes setup agent", hint: "Personalidad, voz, defaults (SOUL.md)" },
      { cmd: "hermes config show", hint: "Muestra toda la configuración actual" },
      { cmd: "hermes status", hint: "Revisa qué está conectado" },
    ],
  },
  {
    title: "Auth",
    commands: [
      { cmd: "hermes login --provider nous", hint: "Entra al Nous Portal" },
      { cmd: "hermes auth", hint: "OAuth con ChatGPT (openai-codex)" },
      { cmd: "hermes logout", hint: "Borra credenciales guardadas" },
    ],
  },
  {
    title: "Skills y herramientas",
    commands: [
      { cmd: "hermes skills list", hint: "Muestra skills bundled + instaladas" },
      { cmd: "hermes skills search <q>", hint: "Busca skills por query" },
      { cmd: "hermes tools", hint: "Activa/desactiva herramientas de Hermes" },
      { cmd: "hermes plugins", hint: "Instalar / actualizar / quitar plugins" },
    ],
  },
  {
    title: "Automatizaciones",
    commands: [
      { cmd: "hermes cron", hint: "Lista y administra jobs agendados" },
      { cmd: "hermes webhook", hint: "Suscripciones a webhooks entrantes" },
      { cmd: "hermes hooks", hint: "Hooks de shell que disparan en eventos" },
    ],
  },
  {
    title: "Mantenimiento",
    commands: [
      { cmd: "hermes doctor", hint: "Diagnostica problemas de la instalación" },
      { cmd: "hermes update", hint: "Actualiza a la última versión de Hermes" },
      { cmd: "hermes backup", hint: "Comprime todo lo que hay en ~/.hermes" },
      { cmd: "hermes dashboard", hint: "Abre la UI web completa en :9119" },
    ],
  },
];

function HermesCliCheatsheet() {
  return (
    <section className="mb-10">
      <div className="mb-5 flex items-baseline justify-between gap-3 px-1">
        <div className="eyebrow">Comandos</div>
        <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
          Clic en cualquier comando para copiar
        </div>
      </div>
      <div className="grid grid-cols-1 gap-x-10 gap-y-6 md:grid-cols-2 lg:grid-cols-3">
        {CLI_CATEGORIES.map((cat) => (
          <CliCategoryCell key={cat.title} cat={cat} />
        ))}
      </div>
    </section>
  );
}

function CliCategoryCell({ cat }: { cat: CliCategory }) {
  // Sobrio a propósito: sin chrome de card, sin fondo — título caps chico
  // y columna de comandos viviendo sobre el fondo de página.
  return (
    <div>
      <div
        className="mb-2 border-b pb-1 font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground"
        style={{ borderColor: "var(--line)" }}
      >
        {cat.title}
      </div>
      <ul className="space-y-1.5">
        {cat.commands.map((c) => (
          <CliCommandRow key={c.cmd} command={c} />
        ))}
      </ul>
    </div>
  );
}

function CliCommandRow({ command }: { command: CliCommand }) {
  const [copied, setCopied] = useState(false);
  function handleCopy() {
    void copyToClipboard(command.cmd).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    });
  }
  return (
    <li>
      <button
        type="button"
        onClick={handleCopy}
        // items-center mantiene el chip "Copiar" en la misma baseline del
        // comando aun cuando el hint de abajo hace wrap.
        className="group flex w-full items-center gap-2 text-left transition-colors"
        title="Clic para copiar"
      >
        <span className="flex-1 truncate font-mono text-[12px] leading-none text-gold-hi">
          {command.cmd}
        </span>
        {/* Chip inline — reserva su slot con min-width para que el layout
            no se mueva en hover; aparece en group-hover o al copiar. */}
        <span
          className={`inline-flex shrink-0 items-center justify-center border px-1.5 py-0.5 font-mono text-[9px] leading-none uppercase tracking-[0.22em] transition-opacity ${copied ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
          style={{
            color: copied ? OK : "var(--muted-foreground)",
            borderColor: copied ? "rgba(54, 217, 138, 0.6)" : "var(--line)",
            background: copied ? "rgba(54, 217, 138, 0.08)" : "rgba(5,5,5,0.35)",
            minWidth: 50,
            height: 18,
          }}
        >
          {copied ? "✓ Copiado" : "Copiar"}
        </span>
      </button>
      {command.hint && (
        <div className="mt-0.5 font-sans text-[11.5px] leading-tight text-muted-foreground">
          {command.hint}
        </div>
      )}
    </li>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Card "corre esto en terminal" — un solo componente para los dos gates
// ("no instalado" y "instalado pero sin API key").
//
// El setup vive en la terminal a propósito: `hermes setup` ya es un gran
// wizard (providers, OAuth, modelos, gateways) y no lo reimplementamos en
// el browser. El valor del dashboard es el chat + insights una vez
// configurado; en cualquier otro estado, esta card entrega el comando
// exacto para copiar y se corre del camino.
// ────────────────────────────────────────────────────────────────────────────

function RunInTerminalCard({
  title,
  body,
  command,
  hint,
}: {
  title: string;
  body: React.ReactNode;
  command: string;
  hint?: string;
}) {
  const [copied, setCopied] = useState(false);
  function handleCopy() {
    void copyToClipboard(command).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }
  return (
    <section className="mb-10">
      <div
        className="relative rounded-[10px] border backdrop-blur-[3px]"
        style={{
          borderColor: "color-mix(in oklab, var(--gold) 30%, transparent)",
          background: "var(--hud-panel)",
        }}
      >
        <StageCorners className="m-1" />
        <div
          className="flex items-center justify-between border-b px-5 py-3"
          style={{ borderColor: "var(--line)" }}
        >
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-gold-hi">
            ❯ Paso en terminal
          </div>
          <img
            src={hermesLogo}
            alt="Hermes"
            className="h-5 w-auto object-contain"
            style={{ filter: `drop-shadow(0 0 10px ${HERMES_GLOW})` }}
          />
        </div>
        <div className="flex flex-col items-center px-6 py-8 text-center md:px-10">
          <h2 className="mb-4 font-display text-2xl font-bold tracking-[0.04em] text-foreground md:text-3xl">
            {title}
          </h2>
          <p className="mb-7 max-w-2xl font-sans text-[14.5px] leading-relaxed text-muted-foreground md:text-[15.5px]">
            {body}
          </p>
          <div className="w-full max-w-2xl border" style={{ borderColor: "var(--line)" }}>
            <div
              className="flex items-center justify-between border-b px-4 py-2"
              style={{ borderColor: "var(--line)" }}
            >
              <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
                Corre esto en tu terminal
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.22em] transition-colors"
                style={{ color: copied ? "var(--gold-hi)" : "var(--muted-foreground)" }}
              >
                <CheckCircle2 className="h-3 w-3" style={{ opacity: copied ? 1 : 0 }} />
                {copied ? "Copiado" : "Copiar"}
              </button>
            </div>
            <div className="px-5 py-4 text-left" style={{ background: "rgba(5,5,5,0.6)" }}>
              <code className="block font-mono text-[13px] break-all text-gold-hi">{command}</code>
            </div>
          </div>
          {hint && (
            <div className="mt-5 max-w-2xl font-mono text-[10.5px] uppercase tracking-[0.18em] text-muted-foreground">
              {hint}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
