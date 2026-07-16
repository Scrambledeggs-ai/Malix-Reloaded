#!/usr/bin/env bun
/**
 * Motor Agéntico — one-shot setup.
 *
 * This is the script the install agent (Claude Code) runs in the user's
 * terminal AFTER `git clone` + `bun install`, BEFORE `bun run dev`. It
 * does the heavy lifting that previously lived in a backend sidecar:
 *
 *   1. Run the aggregator (real machine scan of ~/.claude/, Pinecone,
 *      OpenRouter, Obsidian) → src/data/live-data.json
 *   2. Copy skills/dream → ~/.claude/skills/dream so `claude -p "/dream"`
 *      has a skill to run
 *   3. Install the daily Dream launchd cron (macOS) or print a crontab
 *      snippet (Linux)
 *   4. Tell the user what env keys (Pinecone, OpenRouter, etc.) would
 *      unlock more if they want them, and how to add them
 *
 * Architecture intent: the browser-side wizard is now PURE UI (localStorage
 * only — no fetch, no race, no sidecar to keep alive). All OS-level work
 * happens here in the terminal where the agent already has shell permission.
 *
 * Localhost / no network needed. macOS first-class; Linux degrades.
 */
import { existsSync } from "node:fs";
import { mkdir, cp, writeFile } from "node:fs/promises";
import { homedir, platform } from "node:os";
import { dirname, join } from "node:path";
import { migrateFromClaudeOs } from "./install-dream-cron";

const HOME = homedir();
const REPO_ROOT = join(import.meta.dir, "..");

const c = {
  dim: "\x1b[2m",
  bold: "\x1b[1m",
  reset: "\x1b[0m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  red: "\x1b[31m",
};

function log(line: string) {
  console.log(line);
}

function step(label: string) {
  console.log(`\n${c.bold}${c.cyan}▸ ${label}${c.reset}`);
}

function ok(label: string) {
  console.log(`  ${c.green}✓${c.reset} ${label}`);
}

function warn(label: string) {
  console.log(`  ${c.yellow}⚠${c.reset} ${label}`);
}

function fail(label: string) {
  console.log(`  ${c.red}✗${c.reset} ${label}`);
}

async function runAggregator(): Promise<{ ok: boolean }> {
  const aggregator = join(REPO_ROOT, "scripts", "aggregate.ts");
  if (!existsSync(aggregator)) {
    fail("scripts/aggregate.ts not found — repo state is wrong");
    return { ok: false };
  }
  // process.execPath = absolute path of the bun running THIS script — never
  // depends on PATH (a fresh PowerShell session right after installing Bun
  // wouldn't resolve a bare "bun" and Bun.spawn THROWS on ENOENT).
  const proc = Bun.spawn([process.execPath, "run", aggregator], {
    stdout: "inherit",
    stderr: "inherit",
    stdin: "ignore",
    cwd: REPO_ROOT,
  });
  const exit = await proc.exited;
  if (exit !== 0) {
    fail(`aggregator exited ${exit}`);
    return { ok: false };
  }
  return { ok: true };
}

async function copyDreamSkill(): Promise<{ ok: boolean; path: string }> {
  const src = join(REPO_ROOT, "skills", "dream");
  const dest = join(HOME, ".claude", "skills", "dream");
  if (!existsSync(src)) {
    fail(`bundled /dream skill not found at ${src}`);
    return { ok: false, path: dest };
  }
  try {
    await mkdir(dirname(dest), { recursive: true });
    await cp(src, dest, { recursive: true });
    return { ok: true, path: dest };
  } catch (err) {
    fail(`copying /dream skill failed: ${err instanceof Error ? err.message : String(err)}`);
    return { ok: false, path: dest };
  }
}

// Drop the `personas` skill into ~/.hermes/skills/ so a fresh Hermes session
// loads the rule that "any YAML in ~/.hermes/pantheon/personas/ is a
// first-class local entity". Without this, when an operator creates a new
// persona via the dashboard and then asks Hermes about it ("tell me about
// Orpheus"), Hermes defaults to assuming an external entity (Orpheus TTS,
// the mythology, etc.) and ignores the local YAML they just wrote.
async function copyPersonasSkill(): Promise<{ ok: boolean; path: string; existed: boolean }> {
  const src = join(REPO_ROOT, "skills", "personas");
  const dest = join(HOME, ".hermes", "skills", "personas");
  const existed = existsSync(dest);
  if (!existsSync(src)) {
    fail(`bundled personas skill not found at ${src}`);
    return { ok: false, path: dest, existed };
  }
  try {
    await mkdir(dirname(dest), { recursive: true });
    // recursive copy with overwrite so an existing skill (older version) gets
    // refreshed each time `bun run setup` runs.
    await cp(src, dest, { recursive: true, force: true });
    return { ok: true, path: dest, existed };
  } catch (err) {
    fail(`copying personas skill failed: ${err instanceof Error ? err.message : String(err)}`);
    return { ok: false, path: dest, existed };
  }
}

// Drop the `weekly-report` skill into ~/.claude/skills/ (same pattern as
// copyDreamSkill). On Linux, install-dream-cron.ts wires it to a Sunday
// 08:00 cron automatically; on macOS/Windows it's available to run by hand.
async function copyWeeklyReportSkill(): Promise<{ ok: boolean; path: string }> {
  const src = join(REPO_ROOT, "skills", "weekly-report");
  const dest = join(HOME, ".claude", "skills", "weekly-report");
  if (!existsSync(src)) {
    fail(`bundled /weekly-report skill not found at ${src}`);
    return { ok: false, path: dest };
  }
  try {
    await mkdir(dirname(dest), { recursive: true });
    await cp(src, dest, { recursive: true, force: true });
    return { ok: true, path: dest };
  } catch (err) {
    fail(`copying /weekly-report skill failed: ${err instanceof Error ? err.message : String(err)}`);
    return { ok: false, path: dest };
  }
}

async function wireGitHooks(): Promise<void> {
  // The repo ships a .githooks/pre-commit that scans staged content for
  // common API-key prefixes and refuses commits that include them. It only
  // fires if `core.hooksPath` is pointed at it — git's default is
  // .git/hooks and contributors will silently miss it. Setting hooksPath
  // here is idempotent and local to this clone.
  //
  // Member installs are NOT git checkouts (the bundle ships without .git)
  // and often have no git at all (Bun.spawn THROWS on ENOENT — that would
  // kill the whole setup). Gate + try/catch keep this dev-only nicety from
  // ever blocking an install.
  if (!existsSync(join(REPO_ROOT, ".git"))) {
    return; // not a git checkout (member install) — nothing to wire, stay quiet
  }
  try {
    const proc = Bun.spawn(["git", "config", "--local", "core.hooksPath", ".githooks"], {
      stdout: "ignore",
      stderr: "pipe",
      cwd: REPO_ROOT,
    });
    const exit = await proc.exited;
    if (exit !== 0) {
      warn("could not set core.hooksPath — pre-commit secret-scan disabled");
    } else {
      ok(".githooks/pre-commit wired (secret-scan on commit)");
    }
  } catch {
    warn("git no disponible — pre-commit secret-scan omitido (no afecta al dashboard)");
  }
}

async function installDreamCron(): Promise<{ ok: boolean; detail: string }> {
  // macOS → launchd plist; Windows → Task Scheduler (schtasks). Both branches
  // live in install-dream-cron.ts. Linux/other prints a crontab snippet.
  if (platform() !== "darwin" && platform() !== "win32") {
    return {
      ok: true,
      detail: "plataforma sin auto-instalación — ver install-dream-cron.ts para el snippet de crontab",
    };
  }
  const cronScript = join(REPO_ROOT, "scripts", "install-dream-cron.ts");
  if (!existsSync(cronScript)) {
    return { ok: false, detail: "install-dream-cron.ts not found" };
  }
  const proc = Bun.spawn([process.execPath, "run", cronScript], {
    stdout: "inherit",
    stderr: "inherit",
    stdin: "ignore",
    cwd: REPO_ROOT,
  });
  const exit = await proc.exited;
  if (exit !== 0) {
    return { ok: false, detail: `installer exited ${exit}` };
  }
  return {
    ok: true,
    detail: platform() === "win32" ? "registrado en el Programador de tareas" : "loaded via launchctl",
  };
}

function summarizeEnvKeys() {
  const here = process.env;
  const known = [
    {
      name: "PINECONE_API_KEY",
      unlocks: "vector index counts in your memory graph",
      url: "https://app.pinecone.io",
    },
    {
      name: "OPENROUTER_API_KEY",
      unlocks: "live OpenRouter PAYG balance + per-call burn rate",
      url: "https://openrouter.ai/keys",
    },
    {
      name: "ANTHROPIC_API_KEY",
      unlocks: "raw API mode (only if you don't use Claude Code OAuth)",
      url: "https://console.anthropic.com",
    },
  ];
  const present: string[] = [];
  const missing: { name: string; unlocks: string; url: string }[] = [];
  for (const k of known) {
    if (here[k.name] && here[k.name]!.length > 4) present.push(k.name);
    else missing.push(k);
  }
  return { present, missing };
}

async function main() {
  console.log(`${c.bold}Motor Agéntico — setup${c.reset}`);
  console.log(c.dim + "Escaneo + instalación de skills + cron. Después `bun run dev`." + c.reset);

  // Idempotent migration from legacy paths
  // (~/.claude-os/, com.claude-os.dream.plist) → Motor Agéntico paths.
  // No-op on fresh installs.
  if (migrateFromClaudeOs()) {
    ok("estado migrado desde ~/.claude-os → ~/.motor-agentico");
  }

  step("Escaneo de tu máquina (aggregator)");
  log(c.dim + "  Lee ~/.claude/, ~/.codex/, vaults de Obsidian, Pinecone, OpenRouter." + c.reset);
  if (platform() === "darwin") {
    log(c.dim + "  macOS puede pedirte acceso al keychain en la primera corrida." + c.reset);
  }
  const agg = await runAggregator();
  if (!agg.ok) {
    fail("Aggregator falló — ver output arriba. El wizard igual carga con sample data.");
  } else {
    ok("live-data.json poblado");
  }

  step("Instalar la skill /dream");
  log(c.dim + "  Copia skills/dream/ → ~/.claude/skills/dream/" + c.reset);
  const skill = await copyDreamSkill();
  if (skill.ok) ok(`instalado en ${skill.path}`);
  else fail("skill no instalada — las cards del Sueño van a seguir mostrando samples");

  step("Instalar la skill /weekly-report");
  log(c.dim + "  Copia skills/weekly-report/ → ~/.claude/skills/weekly-report/" + c.reset);
  const weeklySkill = await copyWeeklyReportSkill();
  if (weeklySkill.ok) ok(`instalado en ${weeklySkill.path}`);
  else fail("skill no instalada — el cron semanal no va a tener nada que ejecutar");

  step("Instalar la skill personas en Hermes");
  log(
    c.dim +
      "  Copia skills/personas/ → ~/.hermes/skills/personas/  (para que Hermes reconozca las personas que agregues desde el dashboard)" +
      c.reset,
  );
  const personasSkill = await copyPersonasSkill();
  if (personasSkill.ok) {
    ok(`${personasSkill.existed ? "refrescada" : "instalada"} en ${personasSkill.path}`);
  } else {
    warn(
      "personas skill no instalada — Hermes puede no reconocer nombres de personas que agregues más tarde",
    );
  }

  step(
    platform() === "win32"
      ? "Instalar el cron diario del Sueño (Programador de tareas)"
      : "Instalar el cron diario del Sueño (macOS launchd)",
  );
  const cron = await installDreamCron();
  if (cron.ok) ok(cron.detail);
  else warn(`cron install: ${cron.detail}`);

  step("Conectar git hooks (.githooks/pre-commit secret scan)");
  await wireGitHooks();

  step("Claves API opcionales");
  const envs = summarizeEnvKeys();
  if (envs.present.length > 0) {
    ok(`detectadas: ${envs.present.join(", ")}`);
  }
  if (envs.missing.length > 0) {
    log(c.dim + "  Pega cualquiera en motor-agentico/.env.local para desbloquear más:" + c.reset);
    for (const m of envs.missing) {
      log(`    ${c.yellow}${m.name}${c.reset}${c.dim} — ${m.unlocks}${c.reset}`);
      log(`      ${c.dim}${m.url}${c.reset}`);
    }
  }

  step("Qué escaneamos (todo local, todo automático)");
  log("");
  log(`  ${c.bold}Suscripciones${c.reset}`);
  log(
    platform() === "darwin"
      ? `  ${c.dim}  Claude     ~/.claude/credentials.json + keychain${c.reset}`
      : `  ${c.dim}  Claude     ~/.claude/.credentials.json${c.reset}`,
  );
  log(`  ${c.dim}  ChatGPT    ~/.codex/auth.json (decodifica JWT para el tier del plan)${c.reset}`);
  log(`  ${c.dim}  OpenRouter  variable de entorno OPENROUTER_API_KEY${c.reset}`);
  log("");
  log(`  ${c.bold}Integraciones${c.reset}`);
  log(`  ${c.dim}  Servidores MCP    ~/.claude.json → mcpServers${c.reset}`);
  log(`  ${c.dim}  Plugins de Claude ~/.claude/settings.json → enabledPlugins${c.reset}`);
  log(`  ${c.dim}  Conectores Claude ~/.claude.json → claudeAiMcpEverConnected${c.reset}`);
  log(`  ${c.dim}  Plugins de Codex  ~/.codex/config.toml → [plugins.*]${c.reset}`);
  log(`  ${c.dim}  Claves env-based  FIRECRAWL_API_KEY, SUPABASE_URL, etc.${c.reset}`);
  log("");
  log(`  ${c.bold}Skills${c.reset}`);
  log(`  ${c.dim}  Skills instaladas ~/.gemini/antigravity/skills/*/SKILL.md${c.reset}`);
  log(
    `  ${c.dim}  Tracking de uso   ~/.claude/projects/**/*.jsonl (lecturas de SKILL.md)${c.reset}`,
  );
  log("");
  log(`  ${c.bold}Automatizaciones${c.reset}`);
  log(
    platform() === "win32"
      ? `  ${c.dim}  Tareas Cowork     %APPDATA%\\Claude\\local-agent-mode-sessions\\...\\scheduled-tasks.json${c.reset}`
      : `  ${c.dim}  Tareas Cowork     ~/Library/App Support/Claude/local-agent-mode-sessions/.../scheduled-tasks.json${c.reset}`,
  );
  log(`  ${c.dim}  Codex automations ~/.codex/automations/*/automation.toml${c.reset}`);
  log(`  ${c.dim}  Tareas Claude     ~/.claude/tasks/${c.reset}`);
  log(
    platform() === "win32"
      ? `  ${c.dim}  Cron del Sueño    Programador de tareas → "MotorAgentico Dream"${c.reset}`
      : `  ${c.dim}  Cron del Sueño    ~/Library/LaunchAgents/com.motor-agentico.dream.plist${c.reset}`,
  );
  log("");
  log(`  ${c.bold}Memoria${c.reset}`);
  log(`  ${c.dim}  Archivos memoria  ~/.claude/CLAUDE.md, CLAUDE.md de proyectos${c.reset}`);
  log(
    platform() === "win32"
      ? `  ${c.dim}  Vaults Obsidian   auto-detectados desde %APPDATA%\\obsidian${c.reset}`
      : `  ${c.dim}  Vaults Obsidian   auto-detectados desde ~/Library/Application Support/obsidian${c.reset}`,
  );
  log(`  ${c.dim}  Pinecone          variable de entorno PINECONE_API_KEY${c.reset}`);
  log("");
  log(`  ${c.bold}Actividad${c.reset}`);
  log(`  ${c.dim}  Sesiones + uso    ~/.claude/projects/**/*.jsonl${c.reset}`);
  log(`  ${c.dim}  Uso por modelo    tracking por sesión desde JSONL${c.reset}`);

  // Drop a marker so the next `bun run dev` force-opens the wizard once,
  // even if the browser already has a stale `motor-agentico-config` from a
  // prior install. The vite middleware reads + deletes this file on the
  // first /__just-installed request, so re-runs of `setup` re-arm it.
  try {
    const markerDir = join(HOME, ".motor-agentico");
    await mkdir(markerDir, { recursive: true });
    await writeFile(join(markerDir, "show-wizard"), new Date().toISOString());
  } catch {
    /* non-fatal — wizard will still be reachable at /setup */
  }

  console.log(`\n${c.green}${c.bold}Listo.${c.reset}`);
  console.log(
    `Corre ${c.bold}bun run dev${c.reset} a continuación — abre el dashboard en tu browser.`,
  );
  console.log(
    `${c.dim}Todo lo de arriba se escaneó automáticamente. Sin cuentas que linkear, sin tokens que pegar.${c.reset}`,
  );
  console.log(
    `${c.dim}Re-corre ${c.bold}bun run setup${c.dim} cuando quieras refrescar.${c.reset}`,
  );
}

main().catch((err) => {
  fail(`unexpected: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
