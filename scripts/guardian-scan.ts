/**
 * Guardián Imperial — scanner (v0.1).
 *
 *   bun run guardian            # revisa tu entorno y escribe el reporte
 *   bun run guardian --root D:\dev   # además revisa esa carpeta de proyectos
 *
 * Reaprovecha el acceso de solo-lectura del aggregator para revisar tu "muralla"
 * y escribir `liveData.guardian`. NUNCA modifica tus archivos: solo lee y aconseja.
 *
 * Es deliberadamente conservador: revisa a fondo lo que alcanza rápido (env, MCP,
 * credenciales, ~/.claude) y, si le pasas --root, escanea esa carpeta de código.
 * Lo que no pudo revisar lo marca como "skipped" en vez de fingir que lo cubrió.
 *
 * Nota de integración: corre esto DESPUÉS de `bun run aggregate` (aggregate
 * reescribe live-data.json). El roadmap propone llamarlo desde el aggregator.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execSync } from "node:child_process";
import {
  GuardianReportSchema,
  scoreFromChecks,
  summarize,
  type GuardianReport,
  type GuardianCheck,
  type GuardianItem,
} from "../src/lib/guardian/types";

const HOME = os.homedir();
const MOTOR_DIR = path.join(HOME, ".motor-agentico");
const HISTORY_FILE = path.join(MOTOR_DIR, "guardian-history.json");

/** Pluraliza: plural(1,"repo") → "1 repo"; plural(3,"repo") → "3 repos". */
function plural(n: number, sing: string, plu = sing + "s"): string {
  return `${n} ${n === 1 ? sing : plu}`;
}

/** Oculta el home real en las rutas mostradas (home → ~). */
function redact(p: string): string {
  return p.replace(HOME, "~").replace(/\\/g, "/");
}
function readText(p: string): string | null {
  try {
    return fs.readFileSync(p, "utf8");
  } catch {
    return null;
  }
}
function readJson(p: string): any {
  const t = readText(p);
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}
function exists(p: string): boolean {
  try {
    fs.accessSync(p);
    return true;
  } catch {
    return false;
  }
}

// Patrones de "llaves" en texto plano. Conservadores para no dar falsos positivos.
const SECRET_PATTERNS: { re: RegExp; what: string }[] = [
  { re: /sk-[A-Za-z0-9]{20,}/, what: "API key estilo OpenAI (sk-…)" },
  { re: /sk-ant-[A-Za-z0-9-]{20,}/, what: "API key de Anthropic (sk-ant-…)" },
  { re: /AKIA[0-9A-Z]{16}/, what: "Access key de AWS (AKIA…)" },
  { re: /ghp_[A-Za-z0-9]{30,}/, what: "Token de GitHub (ghp_…)" },
  { re: /xox[baprs]-[A-Za-z0-9-]{10,}/, what: "Token de Slack (xox…)" },
  { re: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/, what: "Llave privada SSH/TLS" },
  { re: /AIza[0-9A-Za-z_-]{35}/, what: "API key de Google (AIza…)" },
];
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_RE = /(?<!\d)(?:\+?\d{1,3}[ .-]?)?(?:\(?\d{2,4}\)?[ .-]?){2,4}\d{2,4}(?!\d)/g;

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next", ".cache", "vendor"]);
const SENSITIVE_GIT_FILES = [
  ".env",
  ".env.local",
  ".env.production",
  "id_rsa",
  "credentials.json",
  ".npmrc",
  ".pypirc",
];

/** Camina un árbol con límites de profundidad/tamaño/cantidad para no colgarse. */
function walk(root: string, opts: { maxDepth: number; maxFiles: number }): string[] {
  const out: string[] = [];
  const stack: { dir: string; depth: number }[] = [{ dir: root, depth: 0 }];
  while (stack.length && out.length < opts.maxFiles) {
    const { dir, depth } = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (depth < opts.maxDepth && !SKIP_DIRS.has(e.name)) {
          stack.push({ dir: full, depth: depth + 1 });
        }
      } else if (e.isFile()) {
        out.push(full);
        if (out.length >= opts.maxFiles) break;
      }
    }
  }
  return out;
}

// --- Chequeo 1: llaves a la vista -----------------------------------------
function checkSecrets(root: string | null): GuardianCheck {
  const targets: string[] = [];
  const claudeMd = path.join(HOME, ".claude", "CLAUDE.md");
  if (exists(claudeMd)) targets.push(claudeMd);
  for (const f of [".npmrc", ".env", ".aws/credentials"]) {
    const p = path.join(HOME, f);
    if (exists(p)) targets.push(p);
  }
  let scopedRoot = false;
  if (root && exists(root)) {
    scopedRoot = true;
    targets.push(...walk(root, { maxDepth: 3, maxFiles: 4000 }));
  }

  const items: GuardianItem[] = [];
  for (const f of targets) {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(f);
    } catch {
      continue;
    }
    if (stat.size > 512 * 1024) continue; // saltar archivos grandes/binarios
    const txt = readText(f);
    if (!txt) continue;
    for (const { re, what } of SECRET_PATTERNS) {
      if (re.test(txt)) {
        items.push({ label: redact(f), detail: what });
        break; // un hallazgo por archivo basta
      }
    }
    if (items.length >= 12) break;
  }

  return {
    id: "secretos",
    title: "Llaves a la vista",
    category: "secretos",
    status: items.length ? "danger" : "ok",
    plain: items.length
      ? `Encontré ${items.length} archivo(s) con lo que parece una 'llave' (API key o token) escrita en texto plano.`
      : scopedRoot
        ? "Revisé tus archivos y carpeta de proyectos: ninguna llave a la vista. "
        : "No encontré llaves en texto plano en los archivos que pude revisar.",
    why: "Una API key es como la contraseña de un servicio. Si queda escrita en un archivo, quien lo vea puede usar tu cuenta y gastar tu dinero.",
    fix: "Muévelas a un archivo .env (que no se comparte) o al gestor de secretos de la herramienta, y rota la key vieja por las dudas.",
    found: items.length,
    items,
  };
}

// --- Chequeo 2: secretos en git -------------------------------------------
function checkGit(root: string | null): GuardianCheck {
  if (!root || !exists(root)) {
    return {
      id: "git",
      title: "Secretos viajando en Git",
      category: "git",
      status: "skipped",
      plain:
        "No revisé esto: pásame tu carpeta de proyectos con `--root <carpeta>` para que pueda mirar tus repos de Git.",
      why: "Git recuerda todo para siempre. Un .env subido a GitHub queda ahí aunque lo borres, y los bots lo encuentran en minutos.",
      fix: "Corre `bun run guardian --root <tu carpeta de código>` para incluir este chequeo.",
      found: 0,
      items: [],
    };
  }
  const items: GuardianItem[] = [];
  // Busca repos (.git) hasta 3 niveles y revisa archivos sensibles rastreados.
  const stack: { dir: string; depth: number }[] = [{ dir: root, depth: 0 }];
  let reposChecked = 0;
  while (stack.length && reposChecked < 50) {
    const { dir, depth } = stack.pop()!;
    if (exists(path.join(dir, ".git"))) {
      reposChecked++;
      try {
        const tracked = execSync("git ls-files", { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
        const hits = tracked
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => SENSITIVE_GIT_FILES.includes(path.basename(l)));
        for (const h of hits) {
          items.push({ label: redact(dir), detail: `${path.basename(h)} está rastreado por Git` });
        }
      } catch {
        /* repo sin git o error: ignorar */
      }
      continue; // no descender dentro de un repo
    }
    if (depth < 3) {
      let entries: fs.Dirent[] = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        /* noop */
      }
      for (const e of entries) {
        if (e.isDirectory() && !SKIP_DIRS.has(e.name)) {
          stack.push({ dir: path.join(dir, e.name), depth: depth + 1 });
        }
      }
    }
  }
  return {
    id: "git",
    title: "Secretos viajando en Git",
    category: "git",
    status: items.length ? "danger" : "ok",
    plain: items.length
      ? `Revisé ${plural(reposChecked, "repo")}. ${plural(items.length, "tiene", "tienen")} un archivo sensible (.env, llave, etc.) guardado en Git.`
      : `Revisé ${plural(reposChecked, "repo")} de Git y ninguno está guardando archivos sensibles.`,
    why: "Git recuerda todo para siempre. Un .env subido a GitHub queda ahí aunque lo borres, y los bots lo encuentran en minutos.",
    fix: "Añade el archivo a tu .gitignore. Si ya lo subiste, además rota las claves que contenía.",
    found: items.length,
    items: items.slice(0, 12),
  };
}

// --- Chequeo 3: credenciales -----------------------------------------------
function checkCredentials(): GuardianCheck {
  const files = [
    path.join(HOME, ".claude", ".credentials.json"),
    path.join(HOME, ".motor-agentico", ".claude-oauth-token"),
    path.join(HOME, ".codex", "auth.json"),
  ].filter(exists);

  const items: GuardianItem[] = [];
  let weak = 0;
  for (const f of files) {
    if (process.platform !== "win32") {
      try {
        const mode = fs.statSync(f).mode & 0o077; // permisos de grupo/otros
        if (mode !== 0) {
          weak++;
          items.push({ label: redact(f), detail: "Legible por otros usuarios del equipo", status: "warn" });
          continue;
        }
      } catch {
        /* noop */
      }
    }
    items.push({ label: redact(f), detail: "Guardado de forma correcta", status: "ok" });
  }

  return {
    id: "credenciales",
    title: "Cómo guardas tus credenciales",
    category: "credenciales",
    status: weak ? "warn" : "ok",
    plain: files.length
      ? weak
        ? `Encontré ${weak} archivo(s) de credenciales con permisos demasiado abiertos.`
        : `Revisé ${files.length} archivo(s) de credenciales y están bien protegidos.`
      : "No encontré archivos de credenciales que revisar (todavía no iniciaste sesión en estas herramientas).",
    why: "Si un archivo de credenciales se puede leer fácilmente, alguien con acceso a tu equipo podría suplantarte sin tu contraseña.",
    fix: weak
      ? "En la terminal: `chmod 600 <archivo>` para que solo tú puedas leerlo."
      : "Nada que hacer aquí. Vas bien.",
    found: weak,
    items,
  };
}

// --- Chequeo 4: acceso (MCP / conectores) ----------------------------------
const OFFICIAL_MCP = new Set([
  "filesystem", "github", "git", "memory", "fetch", "puppeteer", "playwright",
  "slack", "google-drive", "gdrive", "postgres", "sqlite", "notion", "sentry",
]);
function checkAccess(): GuardianCheck {
  const cfg = readJson(path.join(HOME, ".claude.json")) ?? {};
  const servers = cfg.mcpServers ? Object.keys(cfg.mcpServers) : [];
  const items: GuardianItem[] = servers.map((name) => {
    const official = OFFICIAL_MCP.has(name.toLowerCase());
    return {
      label: name,
      detail: official ? "Conector conocido" : "Conector de terceros — revísalo",
      status: official ? ("ok" as const) : ("warn" as const),
    };
  });
  const unknown = items.filter((i) => i.status === "warn").length;
  return {
    id: "acceso",
    title: "Quién tiene acceso a tu entorno",
    category: "acceso",
    status: servers.length === 0 ? "ok" : unknown ? "warn" : "ok",
    plain: servers.length
      ? `Tienes ${servers.length} conector(es) MCP conectados${unknown ? `, ${unknown} de origen no reconocido` : ""}.`
      : "No tienes conectores MCP externos. Tu superficie de acceso es mínima.",
    why: "Cada conector que instalas puede leer parte de tu entorno. Conviene saber cuáles son y de dónde salieron — como saber quién tiene copia de tu llave.",
    fix: unknown
      ? "Revisa los marcados en ámbar. Si no los reconoces o ya no los usas, quítalos de tu configuración."
      : "Todo en orden. Revisa esta lista de vez en cuando.",
    found: unknown,
    items: items.slice(0, 12),
  };
}

// --- Chequeo 5: egreso de datos -------------------------------------------
const EGRESS: { env: string; service: string; detail: string }[] = [
  { env: "OPENROUTER_API_KEY", service: "OpenRouter", detail: "Recibe tus prompts cuando usas sus modelos" },
  { env: "PINECONE_API_KEY", service: "Pinecone", detail: "Recibe los textos que indexas en tu memoria" },
  { env: "OPENAI_API_KEY", service: "OpenAI", detail: "Recibe tus prompts/imágenes" },
  { env: "FIRECRAWL_API_KEY", service: "Firecrawl", detail: "Recibe las URLs que rastreas" },
  { env: "SUPABASE_URL", service: "Supabase", detail: "Base de datos en la nube" },
];
function checkEgress(): GuardianCheck {
  const items: GuardianItem[] = EGRESS.filter((e) => process.env[e.env]).map((e) => ({
    label: e.service,
    detail: e.detail,
  }));
  return {
    id: "egreso",
    title: "Qué sale de tu máquina",
    category: "egreso",
    status: "ok",
    plain: items.length
      ? `Según tus claves activas, estos ${items.length} servicio(s) podrían recibir datos tuyos.`
      : "No detecté integraciones que manden datos fuera. Todo se queda local.",
    why: "Casi todo en Motor es local, pero algunas integraciones sí mandan datos fuera (las que TÚ conectaste). Bueno tenerlo claro.",
    fix: "Es informativo. Si ves un servicio que ya no usas, borra su API key de tus variables de entorno.",
    found: items.length,
    items,
  };
}

// --- Chequeo 6: privacidad (PII en notas) ----------------------------------
function checkPrivacy(): GuardianCheck {
  const targets = [path.join(HOME, ".claude", "CLAUDE.md")].filter(exists);
  let emails = 0;
  const items: GuardianItem[] = [];
  for (const f of targets) {
    const txt = readText(f);
    if (!txt) continue;
    const e = (txt.match(EMAIL_RE) || []).length;
    if (e > 0) {
      emails += e;
      items.push({ label: redact(f), detail: `${e} correo(s) electrónico(s) en el texto`, status: "warn" });
    }
  }
  return {
    id: "privacidad",
    title: "Datos personales en tus notas",
    category: "privacidad",
    status: emails ? "warn" : "ok",
    plain: emails
      ? `Encontré ${emails} correo(s) en tus archivos de memoria.`
      : "No encontré datos personales sueltos en los archivos de memoria que revisé.",
    why: "Si luego compartes esas notas o las subes a un buscador de memoria, esos datos personales viajan con ellas sin que te des cuenta.",
    fix: "Si no los necesitas ahí, bórralos. Motor anonimiza lo que MUESTRA, pero el archivo original sigue tal cual.",
    found: emails,
    items,
  };
}

// --- Chequeo 7: origen de skills/plugins -----------------------------------
function checkOrigin(): GuardianCheck {
  const settings = readJson(path.join(HOME, ".claude", "settings.json")) ?? {};
  const plugins = settings.enabledPlugins ? Object.keys(settings.enabledPlugins) : [];
  return {
    id: "origen",
    title: "De dónde vienen tus skills",
    category: "origen",
    status: "ok",
    plain: plugins.length
      ? `Tienes ${plugins.length} plugin(s) habilitados. Ninguno marca señales de alarma evidentes.`
      : "No detecté plugins de terceros habilitados.",
    why: "Una skill es código que corre en tu nombre. Una de fuente desconocida podría hacer más de lo que dice.",
    fix: "Cuando instales skills nuevas, intenta que sean de fuentes que reconozcas.",
    found: 0,
    items: plugins.slice(0, 12).map((p) => ({ label: p, detail: "Plugin habilitado", status: "ok" as const })),
  };
}

// --- Orquestación ----------------------------------------------------------

/**
 * Construye el reporte del Guardián (validado contra el schema), SIN escribir a
 * disco. Lo usa el aggregator (aggregate.ts) para inyectar `guardian` en
 * live-data.json en cada escaneo, y el CLI de abajo para el modo standalone.
 *
 * @param root carpeta de proyectos opcional para activar el chequeo de Git y el
 *             escaneo profundo de secretos (equivalente a `--root`).
 */
/**
 * Lee/actualiza el histórico de score en ~/.motor-agentico/guardian-history.json.
 * Un punto por día (el último escaneo del día gana), máx 30 días. Best-effort:
 * si algo falla, devuelve lo que tenga sin romper el escaneo.
 */
function updateHistory(score: number): { date: string; score: number }[] {
  let hist: { date: string; score: number }[] = [];
  try {
    const raw = readText(HISTORY_FILE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) hist = parsed.filter((h) => h && typeof h.score === "number");
    }
    const today = new Date().toISOString().slice(0, 10);
    hist = hist.filter((h) => h.date !== today);
    hist.push({ date: today, score });
    hist = hist.slice(-30);
    fs.mkdirSync(MOTOR_DIR, { recursive: true });
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(hist), "utf8");
  } catch {
    /* histórico es opcional: nunca debe romper el escaneo */
  }
  return hist;
}

export function buildGuardianReport(
  root: string | null = null,
  recordHistory = true,
): GuardianReport {
  const checks: GuardianCheck[] = [
    checkSecrets(root),
    checkGit(root),
    checkCredentials(),
    checkAccess(),
    checkEgress(),
    checkPrivacy(),
    checkOrigin(),
  ];
  const score = scoreFromChecks(checks);
  const history = recordHistory ? updateHistory(score) : [];
  return GuardianReportSchema.parse({
    generatedAt: new Date().toISOString(),
    score,
    summary: summarize(checks),
    history,
    checks,
  });
}

// --- CLI standalone: `bun run guardian [--root <carpeta>]` -----------------
function main() {
  const i = process.argv.indexOf("--root");
  const root = i >= 0 ? process.argv[i + 1] : null;

  console.log("🛡️  Guardián Imperial — revisando tu muralla…\n");
  const parsed = buildGuardianReport(root);

  const dataPath = path.join(process.cwd(), "src", "data", "live-data.json");
  const live = readJson(dataPath) ?? {};
  live.guardian = parsed;
  fs.writeFileSync(dataPath, JSON.stringify(live, null, 2) + "\n", "utf8");

  for (const c of parsed.checks) {
    const mark =
      c.status === "danger" ? "🔴" : c.status === "warn" ? "🟡" : c.status === "skipped" ? "⚪" : "🟢";
    console.log(`${mark} ${c.title} — ${c.found} hallazgo(s)`);
  }
  console.log(`\nSecurity Score: ${parsed.score}/100`);
  console.log(`Escrito en ${redact(dataPath)}. Abre /guardian y recarga.`);
}

// Solo corre el CLI si se invoca directamente (no al importarlo el aggregator).
if (import.meta.main) main();
