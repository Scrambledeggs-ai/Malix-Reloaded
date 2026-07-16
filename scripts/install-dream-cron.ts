#!/usr/bin/env bun
/**
 * install-dream-cron.ts
 *
 * Installs (or removes) the daily Dream cron.
 *
 * macOS:
 *   - Writes ~/Library/LaunchAgents/com.motor-agentico.dream.plist
 *   - Loads it with `launchctl` so it fires daily at the configured time
 *     (default 07:00) and runs `claude -p "/dream"` headless. Output is
 *     written to ~/.motor-agentico/dream-cron.log.
 *
 * Windows:
 *   - Writes %USERPROFILE%\.motor-agentico\dream-task.cmd (same pipeline:
 *     aggregate → claude -p "/dream" → aggregate, token from the same
 *     .claude-oauth-token file) and registers it with the Task Scheduler
 *     via `schtasks /Create /SC DAILY` — per-user, no admin needed.
 *
 * Linux / other:
 *   - Prints a clean message + a `crontab` snippet the user can install by
 *     hand. We don't try to write to /etc or invoke `crontab -e` for them.
 *
 * Usage:
 *   bun run scripts/install-dream-cron.ts                # install at 07:00
 *   bun run scripts/install-dream-cron.ts --time 23:30   # custom time
 *   bun run scripts/install-dream-cron.ts --uninstall    # remove
 *
 * Migration note: this script auto-detects the legacy ~/.claude-os/ state
 * directory and the legacy com.claude-os.dream launchd plist (artifacts
 * from earlier versions) and migrates them to the Motor Agéntico
 * branding. Idempotent — re-running after migration is a no-op.
 */

import { existsSync, mkdirSync, writeFileSync, unlinkSync, renameSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const HOME = homedir();
const PLIST_LABEL = "com.motor-agentico.dream";
const PLIST_PATH = join(HOME, "Library", "LaunchAgents", `${PLIST_LABEL}.plist`);
const DREAM_DIR = join(HOME, ".motor-agentico", "dreams");
const STATE_DIR = join(HOME, ".motor-agentico");
const LOG_PATH = join(HOME, ".motor-agentico", "dream-cron.log");
// launchd can't read the macOS Keychain, so headless `claude -p` can't use the
// interactive OAuth login (it 401s). A long-lived token from `claude
// setup-token` lives in this chmod-600 file; the plist sources it into
// CLAUDE_CODE_OAUTH_TOKEN at run time. Kept in a separate file (not inline in
// the plist) so the secret stays out of source/plist and rotation is trivial.
const TOKEN_FILE = join(HOME, ".motor-agentico", ".claude-oauth-token");

// Legacy paths from earlier versions — kept for one-time migration.
const LEGACY_PLIST_LABEL = "com.claude-os.dream";
const LEGACY_PLIST_PATH = join(HOME, "Library", "LaunchAgents", `${LEGACY_PLIST_LABEL}.plist`);
const LEGACY_STATE_DIR = join(HOME, ".claude-os");

/**
 * Migrates legacy ~/.claude-os state to Motor Agéntico paths.
 *
 * Idempotent. Returns true if any migration happened. Safe to call at the
 * top of any script that touches the state dir or plist.
 *
 * 1. If the legacy ~/.claude-os state dir exists and the new dir does NOT
 *    exist yet → rename the legacy dir.
 * 2. If both exist → warn but don't merge (manual decision required).
 * 3. If the legacy com.claude-os.dream plist is loaded → unload and remove
 *    it (the caller is about to install the new com.motor-agentico.dream
 *    plist, so the next install pass takes over).
 */
export function migrateFromClaudeOs(): boolean {
  let migrated = false;

  // 1. State dir migration (~/.claude-os → ~/.motor-agentico)
  if (existsSync(LEGACY_STATE_DIR)) {
    if (!existsSync(STATE_DIR)) {
      try {
        renameSync(LEGACY_STATE_DIR, STATE_DIR);
        console.log(`[migrate] moved ${LEGACY_STATE_DIR} → ${STATE_DIR}`);
        migrated = true;
      } catch (err) {
        console.warn(`[migrate] could not rename ${LEGACY_STATE_DIR}:`, err);
      }
    } else {
      console.warn(
        `[migrate] both ${LEGACY_STATE_DIR} and ${STATE_DIR} exist — keeping new one, merge legacy manually if needed.`,
      );
    }
  }

  // 2. Legacy plist cleanup. Unload (best-effort) then delete the file so
  //    only the new com.motor-agentico.dream plist remains.
  if (existsSync(LEGACY_PLIST_PATH)) {
    spawnSync("launchctl", ["unload", "-w", LEGACY_PLIST_PATH], { stdio: "pipe" });
    try {
      unlinkSync(LEGACY_PLIST_PATH);
      console.log(`[migrate] removed legacy plist: ${LEGACY_PLIST_PATH}`);
      migrated = true;
    } catch (err) {
      console.warn(`[migrate] could not remove ${LEGACY_PLIST_PATH}:`, err);
    }
  }

  return migrated;
}
// Absolute path to the cloned repo — captured at install time so the plist
// keeps working even if the user later moves their shell elsewhere.
const REPO_ROOT = resolve(import.meta.dir, "..");

const IS_WINDOWS = process.platform === "win32";

// Cross-platform "which": `where` on Windows (may print several matches, one
// per line), `which` elsewhere. On Windows prefer a .cmd/.exe/.bat match —
// `where claude` often lists npm's extension-less sh wrapper FIRST, which
// exists on disk but is not executable from cmd.exe/Task Scheduler.
function resolveOnPath(cmd: string): string | undefined {
  try {
    const r = spawnSync(IS_WINDOWS ? "where" : "which", [cmd], { encoding: "utf-8" });
    const lines = r.stdout?.split(/\r?\n/).map((l) => l.trim()).filter(Boolean) ?? [];
    if (IS_WINDOWS) {
      const executable = lines.find((l) => /\.(cmd|exe|bat)$/i.test(l));
      return executable ?? lines[0] ?? undefined;
    }
    return lines[0] || undefined;
  } catch {
    return undefined;
  }
}

// Resolve bun's actual install path so the scheduled job doesn't depend on
// launchd / Task Scheduler inheriting the user's interactive PATH (they
// don't). Falls back to the documented install locations per platform.
const BUN_BIN = (() => {
  const tries = [
    resolveOnPath("bun"),
    ...(IS_WINDOWS
      ? [join(HOME, ".bun", "bin", "bun.exe")]
      : [join(HOME, ".bun", "bin", "bun"), "/opt/homebrew/bin/bun", "/usr/local/bin/bun"]),
  ].filter(Boolean) as string[];
  for (const p of tries) if (existsSync(p)) return p;
  return "bun"; // final fallback — relies on PATH below
})();

// Resolve claude's actual path the same way. The Claude Code CLI is typically
// installed via `npm i -g @anthropic-ai/claude-code`, which puts it under
// nvm's node bin (e.g. ~/.nvm/versions/node/<v>/bin/claude) on POSIX or under
// %APPDATA%\npm\claude.cmd on Windows; the native installer uses
// ~/.local/bin. None of those are on the scheduler's default PATH, so a bare
// `claude` invocation fails ("command not found"). Resolving it here keeps
// the cron working.
const CLAUDE_BIN = (() => {
  const tries = [
    resolveOnPath("claude"),
    ...(IS_WINDOWS
      ? [
          join(process.env.APPDATA ?? join(HOME, "AppData", "Roaming"), "npm", "claude.cmd"),
          join(HOME, ".local", "bin", "claude.exe"),
        ]
      : ["/opt/homebrew/bin/claude", "/usr/local/bin/claude", join(HOME, ".local", "bin", "claude")]),
  ].filter(Boolean) as string[];
  for (const p of tries) if (existsSync(p)) return p;
  return "claude"; // fallback — relies on PATH; warning printed at install time
})();

type Args = {
  uninstall: boolean;
  hour: number;
  minute: number;
  rawTime: string;
};

function parseArgs(argv: string[]): Args {
  let uninstall = false;
  let rawTime = "07:00";
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--uninstall" || a === "-u") {
      uninstall = true;
    } else if (a === "--time" || a === "-t") {
      const next = argv[i + 1];
      if (!next) {
        console.error(`[install-dream-cron] --time requires a HH:MM argument`);
        process.exit(2);
      }
      rawTime = next;
      i++;
    } else if (a === "--help" || a === "-h") {
      printUsageAndExit(0);
    }
  }
  const m = /^([0-2]?\d):([0-5]\d)$/.exec(rawTime);
  if (!m) {
    console.error(`[install-dream-cron] invalid --time "${rawTime}". Use HH:MM (24-hour).`);
    process.exit(2);
  }
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour > 23) {
    console.error(`[install-dream-cron] invalid hour "${hour}" — must be 0-23.`);
    process.exit(2);
  }
  return { uninstall, hour, minute, rawTime };
}

function printUsageAndExit(code: number) {
  console.log(
    [
      "Usage: bun run scripts/install-dream-cron.ts [options]",
      "",
      "Options:",
      "  --time HH:MM      Daily trigger time, 24-hour. Default: 07:00",
      "  --uninstall       Unload and delete the launchd plist",
      "  --help            Show this message",
    ].join("\n"),
  );
  process.exit(code);
}

// Escape a string for safe inclusion as XML character data (text node or
// attribute value). Required because REPO_ROOT and BUN_BIN are interpolated
// into the plist; any `&`, `<`, `>`, `"`, or `'` would otherwise break
// `plutil` parsing or, worse, smuggle additional XML elements.
function xmlEscape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// Wrap an arbitrary string for safe use inside a /bin/sh -c command. We use
// single-quotes which neutralise everything in POSIX sh except the closing
// quote itself; embedded `'` is escaped via the standard close/open dance.
function shellSingleQuote(s: string): string {
  return `'${s.replace(/'/g, `'"'"'`)}'`;
}

function buildPlistXml(hour: number, minute: number): string {
  // Use a single ${HOME}-aware PATH so `claude` resolves whether installed
  // via Homebrew (Apple Silicon: /opt/homebrew/bin), Intel Homebrew
  // (/usr/local/bin), or a system path. launchd does not source the user's
  // shell, so PATH must be set explicitly here.
  // Run the aggregator first so live-data.json is fresh, then fire /dream.
  // The aggregator gives Dream up-to-date metrics to base its prescriptions
  // on; the dashboard also sees the refreshed numbers without the user
  // hitting the Refresh button. Using `;` (not `&&`) so a flaky aggregator
  // run doesn't block the daily Dream review.
  // Source the long-lived OAuth token (if present) before firing claude, so the
  // headless run authenticates without the Keychain. Missing file → the `&&`
  // short-circuits harmlessly and the aggregator still refreshes the dashboard.
  const tokenPart = `TOKEN_FILE=${shellSingleQuote(TOKEN_FILE)}; [ -f "$TOKEN_FILE" ] && export CLAUDE_CODE_OAUTH_TOKEN="$(cat "$TOKEN_FILE")"`;
  const cdPart = `cd ${shellSingleQuote(REPO_ROOT)}`;
  const bunPart = `${shellSingleQuote(BUN_BIN)} run scripts/aggregate.ts`;
  // Headless `-p` has no TTY to approve tool use, and the user's settings.json
  // permissions are empty, so Write is auto-denied without an allowlist — the
  // /dream skill could never persist its JSON. Pre-approve exactly what it
  // needs (Read/Glob/Grep are default-allowed but listed for clarity). NOTE:
  // do NOT add `--bare` — bare mode ignores CLAUDE_CODE_OAUTH_TOKEN and forces
  // an API key, which the operator (subscription auth) doesn't have.
  const dreamPart = `${shellSingleQuote(CLAUDE_BIN)} -p "/dream" --allowedTools "Read,Glob,Grep,Write,Edit"`;
  // Run the aggregator a second time AFTER /dream. The dashboard only learns
  // about a dream through live-data.json (the aggregator scans ~/.motor-agentico
  // /dreams/ into the `dream` field — there is no direct dream endpoint). Without
  // this trailing pass, today's freshly-written prescriptions wouldn't surface
  // until tomorrow's run. Using `;` so neither aggregator pass blocks the chain.
  const command = xmlEscape(`${tokenPart}; ${cdPart} && ${bunPart} ; ${dreamPart} ; ${bunPart}`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${PLIST_LABEL}</string>

  <key>ProgramArguments</key>
  <array>
    <string>/bin/sh</string>
    <string>-lc</string>
    <string>${command}</string>
  </array>

  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key>
    <integer>${hour}</integer>
    <key>Minute</key>
    <integer>${minute}</integer>
  </dict>

  <key>RunAtLoad</key>
  <false/>

  <key>WorkingDirectory</key>
  <string>${xmlEscape(HOME)}</string>

  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>${xmlEscape(`${HOME}/.bun/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin`)}</string>
    <key>HOME</key>
    <string>${xmlEscape(HOME)}</string>
  </dict>

  <key>StandardOutPath</key>
  <string>${xmlEscape(LOG_PATH)}</string>
  <key>StandardErrorPath</key>
  <string>${xmlEscape(LOG_PATH)}</string>
</dict>
</plist>
`;
}

function ensureDirs() {
  const dirs = [STATE_DIR, DREAM_DIR];
  if (process.platform === "darwin") dirs.push(join(HOME, "Library", "LaunchAgents"));
  for (const d of dirs) {
    if (!existsSync(d)) {
      mkdirSync(d, { recursive: true });
    }
  }
  if (!existsSync(LOG_PATH)) {
    writeFileSync(LOG_PATH, "", { flag: "a" });
  }
}

function runLaunchctl(args: string[], { ignoreFailure = false }: { ignoreFailure?: boolean } = {}) {
  const r = spawnSync("launchctl", args, { stdio: "pipe", encoding: "utf-8" });
  if (r.status !== 0 && !ignoreFailure) {
    const cmd = ["launchctl", ...args].join(" ");
    console.error(`[install-dream-cron] command failed: ${cmd}`);
    if (r.stderr) console.error(r.stderr.trim());
    return false;
  }
  return true;
}

function warnIfClaudeBinUnresolved() {
  // If the resolver fell through to bare "claude", the plist will rely on
  // launchd's PATH — which doesn't include nvm or any user-installed node
  // bins. The cron will silently exit 127 at 7am tomorrow. Better to flag
  // it now than to debug "no prescriptions" days later.
  if (CLAUDE_BIN === "claude") {
    const scheduler = IS_WINDOWS ? "Task Scheduler" : "launchd";
    console.warn("");
    console.warn(`[install-dream] WARNING: could not resolve absolute path to 'claude'.`);
    console.warn(`[install-dream] The cron will rely on ${scheduler}'s PATH, which usually fails.`);
    console.warn(
      `[install-dream] Install Claude Code first or add its bin dir to your shell PATH,`,
    );
    console.warn(`[install-dream] then re-run: bun run install-dream`);
    console.warn("");
  }
}

function warnIfDreamSkillMissing() {
  // The cron will fire `claude -p "/dream"` at the configured time. If the user
  // hasn't actually copied the bundled skill into ~/.claude/skills/dream/, the
  // slash command is unknown, the cron silently does nothing, and the dashboard
  // shows samples forever. Warn loudly but don't block — the user might have
  // a custom skill location.
  const skillPath = join(HOME, ".claude", "skills", "dream", "SKILL.md");
  if (!existsSync(skillPath)) {
    console.warn("");
    console.warn(`[install-dream] WARNING: ~/.claude/skills/dream/SKILL.md not found.`);
    console.warn(
      `[install-dream] The cron will fire at the configured time but Claude won't know /dream.`,
    );
    console.warn(`[install-dream] Install the skill first:`);
    if (IS_WINDOWS) {
      console.warn(
        `[install-dream]   (PowerShell) Copy-Item -Recurse skills\\dream "$env:USERPROFILE\\.claude\\skills\\dream"`,
      );
    } else {
      console.warn(
        `[install-dream]   mkdir -p ~/.claude/skills && cp -r skills/dream ~/.claude/skills/dream`,
      );
    }
    console.warn(`[install-dream] Then re-run: bun run install-dream`);
    console.warn("");
  }
}

function warnIfDreamTokenMissing() {
  // launchd jobs can't read the login Keychain, so headless `claude -p` can't
  // use the interactive OAuth login and fails with a 401. The plist sources a
  // long-lived token from TOKEN_FILE into CLAUDE_CODE_OAUTH_TOKEN. If that file
  // is missing, the cron still refreshes the dashboard but the /dream step
  // 401s — warn so the user knows the one manual step that's left.
  if (!existsSync(TOKEN_FILE)) {
    console.warn("");
    console.warn(`[install-dream] WARNING: no auth token at ${TOKEN_FILE}.`);
    if (IS_WINDOWS) {
      console.warn(`[install-dream] Task Scheduler runs headless, so 'claude -p "/dream"'`);
      console.warn(`[install-dream] will 401 without a long-lived token.`);
      console.warn(`[install-dream] Fix once, in your own terminal (Claude subscription):`);
      console.warn(`[install-dream]   claude setup-token      # approve in browser, copy the token`);
      console.warn(
        `[install-dream]   (PowerShell) Get-Clipboard | Set-Content -NoNewline -Encoding ascii "${TOKEN_FILE}"`,
      );
    } else {
      console.warn(`[install-dream] launchd can't read the Keychain, so the headless`);
      console.warn(`[install-dream] 'claude -p "/dream"' run will 401 without a token.`);
      console.warn(`[install-dream] Fix once, in your own terminal (Claude subscription):`);
      console.warn(`[install-dream]   claude setup-token      # approve in browser, copy the token`);
      console.warn(`[install-dream]   umask 077 && pbpaste > ${TOKEN_FILE}`);
    }
    console.warn(`[install-dream] Then the daily cron authenticates fine (token lasts ~1 year).`);
    console.warn("");
  }
}

function installMac(hour: number, minute: number, rawTime: string) {
  // Migrate any legacy ~/.claude-os state + plist BEFORE we touch new paths.
  migrateFromClaudeOs();
  ensureDirs();
  warnIfClaudeBinUnresolved();
  warnIfDreamSkillMissing();
  warnIfDreamTokenMissing();

  const xml = buildPlistXml(hour, minute);
  writeFileSync(PLIST_PATH, xml, "utf-8");
  console.log(`[install-dream-cron] wrote plist: ${PLIST_PATH}`);

  // Best-effort unload first (idempotent re-install). Ignore failures —
  // launchctl prints a non-zero status when the job isn't loaded yet.
  runLaunchctl(["unload", "-w", PLIST_PATH], { ignoreFailure: true });

  const ok = runLaunchctl(["load", "-w", PLIST_PATH]);
  if (!ok) {
    console.error("");
    console.error("[install-dream-cron] launchctl load failed.");
    console.error(`  Try manually:  launchctl load -w ${PLIST_PATH}`);
    process.exit(1);
  }

  console.log("");
  console.log(`Dream cron installed. Next run: tomorrow ${rawTime}.`);
  console.log(`At each run: refreshes the dashboard's live-data.json, then`);
  console.log(`fires /dream so prescriptions are based on up-to-date metrics.`);
  console.log(`Logs: ${LOG_PATH}`);
  console.log(`Plist: ${PLIST_PATH}`);
  console.log("");
  console.log("To trigger an on-demand run right now:");
  console.log(
    `  cd ${REPO_ROOT} && bun run scripts/aggregate.ts && claude -p "/dream" --allowedTools "Read,Glob,Grep,Write,Edit" && bun run scripts/aggregate.ts`,
  );
  console.log("");
  console.log("To remove:");
  console.log("  bun run uninstall-dream");
}

function uninstallMac() {
  // Also wipe the legacy plist if it's still hanging around.
  migrateFromClaudeOs();
  if (existsSync(PLIST_PATH)) {
    runLaunchctl(["unload", "-w", PLIST_PATH], { ignoreFailure: true });
    try {
      unlinkSync(PLIST_PATH);
      console.log(`[install-dream-cron] removed plist: ${PLIST_PATH}`);
    } catch (err) {
      console.warn(`[install-dream-cron] could not remove ${PLIST_PATH}:`, err);
    }
  } else {
    console.log(`[install-dream-cron] no plist at ${PLIST_PATH} — nothing to do.`);
  }
  console.log(
    `Dream cron uninstalled. Log file kept at ${LOG_PATH} (delete manually if you want).`,
  );
}

// ── Windows (Task Scheduler) ──────────────────────────────────────────────

const TASK_NAME = "MotorAgentico Dream";
const TASK_CMD_PATH = join(STATE_DIR, "dream-task.cmd");

// In batch files a literal % starts variable expansion — any % inside an
// interpolated path (rare but legal in folder names) must be doubled.
function batchEscapePercent(s: string): string {
  return s.replace(/%/g, "%%");
}

// Render a path for safe embedding in the .cmd. Paths under HOME become
// %USERPROFILE%-relative: cmd.exe expands the variable at RUN time in the
// system codepage, so usernames with accents (C:\Users\José) survive even
// though we write the file as UTF-8 (cmd reads it as OEM codepage — literal
// non-ASCII path bytes would be garbled, env-var expansion is immune).
function toBatchPath(p: string): string {
  // Boundary check: HOME=C:\Users\Jose must NOT prefix-match
  // C:\Users\Joseph\… (would yield %USERPROFILE%ph\…, a broken path).
  if (
    p.toLowerCase().startsWith(HOME.toLowerCase()) &&
    (p.length === HOME.length || p[HOME.length] === "\\" || p[HOME.length] === "/")
  ) {
    return `%USERPROFILE%${batchEscapePercent(p.slice(HOME.length))}`;
  }
  return batchEscapePercent(p);
}

function buildTaskCmd(): string {
  const repo = toBatchPath(REPO_ROOT);
  const bun = toBatchPath(BUN_BIN);
  const claude = toBatchPath(CLAUDE_BIN);
  const log = toBatchPath(LOG_PATH);
  const token = toBatchPath(TOKEN_FILE);
  // Notes on the batch dialect (deliberate choices — don't "simplify"):
  //  - ASCII-only content: cmd.exe reads the file in the OEM codepage, NOT
  //    UTF-8 — accented characters would be garbled (comments included).
  //  - `call` is required for .cmd/.bat shims (npm installs claude.cmd);
  //    without it the script would terminate at the first shim. Harmless
  //    for .exe targets.
  //  - `set /p VAR=<file` reads the FIRST line of the token file — the token
  //    is single-line. The file must be ASCII/UTF-8 without BOM (the
  //    install docs write it with `Set-Content -Encoding ascii`).
  //  - `cd /d` switches drive AND directory (plain `cd` won't change drive).
  //  - Same pipeline as the macOS plist: aggregate -> /dream -> aggregate,
  //    each step runs regardless of the previous one's exit code (mirrors
  //    the plist's `;` chaining).
  //  - CRLF line endings are mandatory for cmd.exe (written below).
  const lines = [
    `@echo off`,
    `rem Motor Agentico - Dream diario (generado por install-dream-cron.ts)`,
    `rem Pipeline: aggregator -> claude -p "/dream" -> aggregator. Log: dream-cron.log`,
    `set "TOKEN_FILE=${token}"`,
    `if exist "%TOKEN_FILE%" set /p CLAUDE_CODE_OAUTH_TOKEN=<"%TOKEN_FILE%"`,
    `cd /d "${repo}"`,
    `call "${bun}" run scripts/aggregate.ts >> "${log}" 2>&1`,
    `call "${claude}" -p "/dream" --allowedTools "Read,Glob,Grep,Write,Edit" >> "${log}" 2>&1`,
    `call "${bun}" run scripts/aggregate.ts >> "${log}" 2>&1`,
    ``,
  ];
  return lines.join("\r\n");
}

// Task Scheduler XML definition. Registering via /XML (instead of plain
// /SC DAILY) unlocks <StartWhenAvailable>: a laptop asleep at the trigger
// time runs the task as soon as it wakes — with /SC DAILY the run is simply
// skipped, and a morning cron on a laptop would almost never fire.
// Written as UTF-16LE with BOM — the native encoding Task Scheduler itself
// exports, which also makes accented usernames in <Command> safe.
const TASK_VBS_PATH = join(STATE_DIR, "dream-task.vbs");

// Invisible launcher: running the .cmd directly from Task Scheduler pops a
// black console window for the WHOLE run (minutes of aggregate + claude)
// every morning. wscript + .Run(…, 0) is the standard zero-window pattern.
// ASCII-only and %USERPROFILE% expanded at runtime by WScript.Shell, so the
// file is codepage-proof regardless of the username.
function buildTaskVbs(): string {
  return [
    `' Motor Agentico - lanza dream-task.cmd sin ventana de consola`,
    `Dim sh: Set sh = CreateObject("WScript.Shell")`,
    `sh.Run """" & sh.ExpandEnvironmentStrings("%USERPROFILE%") & "\\.motor-agentico\\dream-task.cmd" & """", 0, False`,
    ``,
  ].join("\r\n");
}

function buildTaskXml(hour: number, minute: number): string {
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  // UTF-16 file → accents in the GUI-visible Description are safe. The
  // Exec runs wscript with the .vbs (invisible window); Task Scheduler
  // passes Arguments as Unicode, so the literal path is codepage-safe here.
  const vbs = xmlEscape(TASK_VBS_PATH);
  return `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Description>Motor Agéntico — Revisión del Sueño diaria (aggregate + /dream)</Description>
  </RegistrationInfo>
  <Triggers>
    <CalendarTrigger>
      <StartBoundary>2026-01-01T${hh}:${mm}:00</StartBoundary>
      <Enabled>true</Enabled>
      <ScheduleByDay>
        <DaysInterval>1</DaysInterval>
      </ScheduleByDay>
    </CalendarTrigger>
  </Triggers>
  <Principals>
    <Principal id="Author">
      <LogonType>InteractiveToken</LogonType>
      <RunLevel>LeastPrivilege</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <ExecutionTimeLimit>PT1H</ExecutionTimeLimit>
    <Enabled>true</Enabled>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>C:\\Windows\\System32\\wscript.exe</Command>
      <Arguments>"${vbs}"</Arguments>
    </Exec>
  </Actions>
</Task>
`;
}

function installWindows(hour: number, minute: number, rawTime: string) {
  migrateFromClaudeOs();
  ensureDirs();
  warnIfClaudeBinUnresolved();
  warnIfDreamSkillMissing();
  warnIfDreamTokenMissing();

  const cmdBody = buildTaskCmd();
  // cmd.exe reads .cmd files in the OEM codepage, not UTF-8: any non-ASCII
  // byte (repo on D:\Año\…, bun in an accented dir outside HOME) would be
  // garbled and fail silently every morning. Abort loudly instead.
  if (!/^[\x00-\x7F]*$/.test(cmdBody)) {
    console.error("");
    console.error("[install-dream-cron] el path del proyecto (o de bun/claude) contiene");
    console.error("caracteres no-ASCII fuera de tu carpeta de usuario — cmd.exe no puede");
    console.error("ejecutarlo de forma fiable. Mueve el proyecto bajo tu carpeta de usuario");
    console.error(`(p.ej. ${join(HOME, "Motor Agentico")}) y re-corre: bun run install-dream`);
    process.exit(1);
  }
  writeFileSync(TASK_CMD_PATH, cmdBody, "utf-8");
  writeFileSync(TASK_VBS_PATH, buildTaskVbs(), "utf-8");
  console.log(`[install-dream-cron] wrote task script: ${TASK_CMD_PATH}`);

  const st = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  // Sidecar metadata so the dashboard's cron timeline can show the schedule
  // without shelling out to `schtasks /Query` on every request.
  writeFileSync(
    join(STATE_DIR, "dream-task.json"),
    JSON.stringify({ taskName: TASK_NAME, time: st }, null, 2),
    "utf-8",
  );

  // Preferred path: register via XML for StartWhenAvailable (see buildTaskXml).
  // UTF-16LE + BOM is the canonical Task Scheduler encoding.
  const xmlPath = join(STATE_DIR, "dream-task.xml");
  let registered = false;
  try {
    // "﻿" = BOM, required up front for Task Scheduler's UTF-16 parsing.
    writeFileSync(xmlPath, Buffer.from("﻿" + buildTaskXml(hour, minute), "utf16le"));
    const rx = spawnSync("schtasks", ["/Create", "/F", "/TN", TASK_NAME, "/XML", xmlPath], {
      stdio: "pipe",
      encoding: "utf-8",
    });
    registered = rx.status === 0;
    if (!registered && rx.stderr) {
      console.warn(`[install-dream-cron] /XML register failed, trying /SC DAILY fallback:`);
      console.warn(`  ${rx.stderr.trim().split("\n")[0]}`);
    }
  } catch {
    /* fall through to /SC DAILY */
  }

  if (!registered) {
    // Fallback: plain daily schedule. Works everywhere but skips the run if
    // the machine is asleep at the trigger time — warn so it's not a mystery.
    // /TR needs embedded quotes so paths with spaces (C:\Users\Juan Perez\…)
    // survive Task Scheduler's own parsing. /F overwrites (idempotent).
    const r = spawnSync(
      "schtasks",
      ["/Create", "/F", "/SC", "DAILY", "/ST", st, "/TN", TASK_NAME, "/TR", `"${TASK_CMD_PATH}"`],
      { stdio: "pipe", encoding: "utf-8" },
    );
    if (r.status !== 0) {
      console.error("");
      console.error("[install-dream-cron] schtasks /Create failed.");
      if (r.stderr) console.error(r.stderr.trim());
      console.error("");
      console.error("Instalación manual (una vez):");
      console.error(`  1. Abre "Programador de tareas" (Task Scheduler).`);
      console.error(`  2. Crear tarea básica → diaria a las ${rawTime}.`);
      console.error(`  3. Acción: iniciar el programa  ${TASK_CMD_PATH}`);
      process.exit(1);
    }
    console.warn(
      `[install-dream-cron] registrado con /SC DAILY (sin StartWhenAvailable): si el equipo está apagado o dormido a las ${rawTime}, esa corrida se salta.`,
    );
  }

  console.log("");
  console.log(
    `Dream cron installed (Task Scheduler). Corre cada día a las ${rawTime} (hoy mismo si aún no pasó la hora).`,
  );
  console.log(`At each run: refreshes the dashboard's live-data.json, then`);
  console.log(`fires /dream so prescriptions are based on up-to-date metrics.`);
  console.log(`Si el equipo está dormido a esa hora, corre al despertar (StartWhenAvailable).`);
  console.log(`Límite conocido: con la sesión de Windows CERRADA (equipo encendido), esa`);
  console.log(`corrida se salta — se retoma al día siguiente.`);
  console.log(`Logs: ${LOG_PATH}`);
  console.log(`Task: ${TASK_NAME}  (verify: schtasks /Query /TN "${TASK_NAME}")`);
  console.log("");
  console.log("To trigger an on-demand run right now:");
  console.log(`  "${TASK_CMD_PATH}"`);
  console.log("");
  console.log("To remove:");
  console.log("  bun run uninstall-dream");
}

function uninstallWindows() {
  migrateFromClaudeOs();
  const r = spawnSync("schtasks", ["/Delete", "/F", "/TN", TASK_NAME], {
    stdio: "pipe",
    encoding: "utf-8",
  });
  if (r.status === 0) {
    console.log(`[install-dream-cron] removed scheduled task: ${TASK_NAME}`);
  } else {
    console.log(`[install-dream-cron] no scheduled task "${TASK_NAME}" — nothing to do.`);
  }
  for (const p of [
    TASK_CMD_PATH,
    TASK_VBS_PATH,
    join(STATE_DIR, "dream-task.json"),
    join(STATE_DIR, "dream-task.xml"),
  ]) {
    if (!existsSync(p)) continue;
    try {
      unlinkSync(p);
      console.log(`[install-dream-cron] removed: ${p}`);
    } catch (err) {
      console.warn(`[install-dream-cron] could not remove ${p}:`, err);
    }
  }
  console.log(
    `Dream cron uninstalled. Log file kept at ${LOG_PATH} (delete manually if you want).`,
  );
}

function printLinuxFallback(hour: number, minute: number, rawTime: string) {
  const cron = buildLinuxCronLine(hour, minute);
  console.log("[install-dream-cron] Only macOS is auto-installable (launchd plist).");
  console.log("");
  console.log(`Detected platform: ${process.platform}`);
  console.log("");
  console.log(`To install the Dream cron manually on Linux at ${rawTime} daily:`);
  console.log("");
  console.log("  1. Make sure ~/.motor-agentico/dreams exists:");
  console.log(`       mkdir -p ${DREAM_DIR}`);
  console.log("");
  console.log("  2. Add this line to your crontab (run `crontab -e`):");
  console.log("");
  console.log(`       ${cron}`);
  console.log("");
  console.log("  3. Confirm `claude` resolves on your $PATH (cron has a minimal env).");
  console.log("");
  console.log('Windows: use Task Scheduler to run `claude -p "/dream"` daily.');
}

// ── Linux native cron (MALIX) ───────────────────────────────────────────────
// Unlike the fallback above (manual snippet only), this reads/writes the
// user's real crontab via `crontab -l` / `crontab -` — same automation level
// macOS (launchd) and Windows (Task Scheduler) already get.

const MALIX_CRON_MARKER = "# malix-dream-cron";

function buildLinuxCronLine(hour: number, minute: number): string {
  const tokenPart = `TOKEN_FILE=${shellSingleQuote(TOKEN_FILE)}; [ -f "$TOKEN_FILE" ] && export CLAUDE_CODE_OAUTH_TOKEN="$(cat "$TOKEN_FILE")"`;
  const cdPart = `cd ${shellSingleQuote(REPO_ROOT)}`;
  const bunPart = `${shellSingleQuote(BUN_BIN)} run scripts/aggregate.ts`;
  const dreamPart = `${shellSingleQuote(CLAUDE_BIN)} -p "/dream" --allowedTools "Read,Glob,Grep,Write,Edit"`;
  const cmd = `${tokenPart}; ${cdPart} && ${bunPart} ; ${dreamPart} ; ${bunPart} >> ${shellSingleQuote(LOG_PATH)} 2>&1`;
  return `${minute} ${hour} * * * /bin/sh -c '${cmd.replace(/'/g, `'"'"'`)}'`;
}

function readCrontab(): string {
  const r = spawnSync("crontab", ["-l"], { encoding: "utf-8" });
  return r.status === 0 ? (r.stdout ?? "") : "";
}

function writeCrontab(text: string) {
  const write = spawnSync("crontab", ["-"], {
    input: text,
    encoding: "utf-8",
    stdio: ["pipe", "pipe", "pipe"],
  });
  if (write.status !== 0) {
    console.error("[install-dream-cron] crontab write failed:");
    console.error(write.stderr);
    process.exit(1);
  }
}

function installLinux(hour: number, minute: number, rawTime: string) {
  migrateFromClaudeOs();
  ensureDirs();
  warnIfClaudeBinUnresolved();
  warnIfDreamSkillMissing();
  warnIfDreamTokenMissing();

  const newLine = buildLinuxCronLine(hour, minute);
  const filtered = readCrontab()
    .split("\n")
    .filter((l) => !l.includes(MALIX_CRON_MARKER) && !l.includes("malix-dream") && !l.includes("motor-agentico-dream"))
    .join("\n")
    .replace(/\n+$/, "");

  writeCrontab((filtered ? filtered + "\n" : "") + `${newLine} ${MALIX_CRON_MARKER}\n`);

  console.log("");
  console.log(`Dream cron installed on Linux. Next run: tomorrow at ${rawTime}.`);
  console.log(`Pipeline: aggregate → /dream → aggregate (metrics stay fresh).`);
  console.log(`Logs: ${LOG_PATH}`);
  console.log("");
  console.log("To trigger a run now:");
  console.log(`  cd ${REPO_ROOT} && ${BUN_BIN} run scripts/aggregate.ts && ${CLAUDE_BIN} -p "/dream" --allowedTools "Read,Glob,Grep,Write,Edit" && ${BUN_BIN} run scripts/aggregate.ts`);
  console.log("");
  console.log("To remove:");
  console.log("  bun run scripts/install-dream-cron.ts --uninstall");
}

function uninstallLinux() {
  const filtered = readCrontab()
    .split("\n")
    .filter((l) => !l.includes(MALIX_CRON_MARKER) && !l.includes("malix-dream") && !l.includes("motor-agentico-dream"))
    .join("\n")
    .replace(/\n+$/, "");

  writeCrontab(filtered + "\n");
  console.log("[install-dream-cron] Dream cron removed from crontab.");
  console.log(`Log kept at ${LOG_PATH} — delete manually if you want.`);
}

// ── Weekly report cron (Linux) ──────────────────────────────────────────────

const WEEKLY_LOG_PATH = join(HOME, ".motor-agentico", "weekly-cron.log");
const WEEKLY_MARKER = "# malix-weekly-report";

function buildLinuxWeeklyCronLine(hour: number, minute: number): string {
  const tokenPart = `TOKEN_FILE=${shellSingleQuote(TOKEN_FILE)}; [ -f "$TOKEN_FILE" ] && export CLAUDE_CODE_OAUTH_TOKEN="$(cat "$TOKEN_FILE")"`;
  const cdPart = `cd ${shellSingleQuote(REPO_ROOT)}`;
  const bunPart = `${shellSingleQuote(BUN_BIN)} run scripts/aggregate.ts`;
  const reportPart = `${shellSingleQuote(CLAUDE_BIN)} -p "/weekly-report" --allowedTools "Read,Glob,Grep,Write"`;
  const cmd = `${tokenPart}; ${cdPart} && ${bunPart} ; ${reportPart} >> ${shellSingleQuote(WEEKLY_LOG_PATH)} 2>&1`;
  // Corre todos los domingos a la hora dada.
  return `${minute} ${hour} * * 0 /bin/sh -c '${cmd.replace(/'/g, `'"'"'`)}'`;
}

function installLinuxWeekly(hour = 8, minute = 0) {
  ensureDirs();
  const newLine = buildLinuxWeeklyCronLine(hour, minute);
  const filtered = readCrontab()
    .split("\n")
    .filter((l) => !l.includes(WEEKLY_MARKER))
    .join("\n")
    .replace(/\n+$/, "");

  writeCrontab((filtered ? filtered + "\n" : "") + `${newLine} ${WEEKLY_MARKER}\n`);

  console.log(
    `Weekly report cron installed. Fires every Sunday at ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}.`,
  );
  console.log(`Logs: ${WEEKLY_LOG_PATH}`);
}

function uninstallLinuxWeekly() {
  const filtered = readCrontab()
    .split("\n")
    .filter((l) => !l.includes(WEEKLY_MARKER))
    .join("\n")
    .replace(/\n+$/, "");
  writeCrontab(filtered + "\n");
  console.log("[install-dream-cron] Weekly report cron removed.");
}

// ── End weekly cron ─────────────────────────────────────────────────────────

// ── End Linux native cron ───────────────────────────────────────────────────

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (process.platform === "darwin") {
    if (args.uninstall) {
      uninstallMac();
      return;
    }
    installMac(args.hour, args.minute, args.rawTime);
    return;
  }

  if (process.platform === "win32") {
    if (args.uninstall) {
      uninstallWindows();
      return;
    }
    installWindows(args.hour, args.minute, args.rawTime);
    return;
  }

  if (process.platform === "linux") {
    if (args.uninstall) {
      uninstallLinux();
      uninstallLinuxWeekly();
      return;
    }
    installLinux(args.hour, args.minute, args.rawTime);
    installLinuxWeekly(8, 0); // /weekly-report — domingos 08:00
    return;
  }

  // Other platforms: manual crontab snippet only.
  if (args.uninstall) {
    console.log("[install-dream-cron] auto-uninstall is macOS/Windows-only. On Linux, edit your crontab.");
    process.exit(0);
  }
  warnIfDreamSkillMissing();
  printLinuxFallback(args.hour, args.minute, args.rawTime);
  process.exit(0);
}

// Guard: setup.ts imports migrateFromClaudeOs from this module — without the
// guard, that import would run main() (i.e. install the cron) as a side
// effect. Only run when invoked directly: `bun run scripts/install-dream-cron.ts`.
if (import.meta.main) main();
