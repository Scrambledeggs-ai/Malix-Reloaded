/**
 * One-time client-side migration from legacy `claude-os.*` / `claude-os-*`
 * storage keys (legacy keys from earlier versions) to the
 * Motor Agéntico `motor-agentico.*` / `motor-agentico-*` naming.
 *
 * Runs once on app boot, gated by a sentinel flag so subsequent boots are
 * no-ops. Touches both localStorage and sessionStorage.
 *
 * Strategy:
 *  - For every key starting with `claude-os.` or `claude-os-` (or the
 *    sessionStorage variants `claude-os.`), compute the new key by
 *    swapping the prefix.
 *  - If the new key does NOT already exist (user's first migration), copy
 *    the value across. If the new key DOES exist (re-migration / collision),
 *    keep the new value — the user already wrote it, so it wins.
 *  - After all keys are processed, remove the legacy keys. This is full
 *    migration, not aliased dual-write — the user picked the "clean rename"
 *    path. If they want to roll back, the legacy values are gone.
 *  - Write the sentinel last so a partial migration (page refreshed mid-run)
 *    retries on next boot.
 *
 * Safe in SSR / no-window environments — exits early if `window` is undefined.
 */

const SENTINEL_KEY = "motor-agentico.migrated-from-claude-os.v1";
const LEGACY_PREFIXES = ["claude-os.", "claude-os-"];
const NEW_PREFIX_DOT = "motor-agentico.";
const NEW_PREFIX_DASH = "motor-agentico-";

function newKeyFor(legacyKey: string): string | null {
  if (legacyKey.startsWith("claude-os.")) {
    return NEW_PREFIX_DOT + legacyKey.slice("claude-os.".length);
  }
  if (legacyKey.startsWith("claude-os-")) {
    return NEW_PREFIX_DASH + legacyKey.slice("claude-os-".length);
  }
  return null;
}

function migrateOne(storage: Storage): number {
  let moved = 0;
  // Snapshot keys first — mutating storage mid-iteration would skip entries.
  const legacyKeys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && LEGACY_PREFIXES.some((p) => k.startsWith(p))) {
      legacyKeys.push(k);
    }
  }
  for (const legacyKey of legacyKeys) {
    const newKey = newKeyFor(legacyKey);
    if (!newKey) continue;
    const value = storage.getItem(legacyKey);
    if (value === null) {
      storage.removeItem(legacyKey);
      continue;
    }
    // Don't clobber a value the user has already set under the new key.
    if (storage.getItem(newKey) === null) {
      try {
        storage.setItem(newKey, value);
      } catch {
        // Quota / disabled — give up on this key, leave legacy intact for retry.
        continue;
      }
    }
    storage.removeItem(legacyKey);
    moved++;
  }
  return moved;
}

/**
 * Runs the migration if it hasn't run yet. Idempotent. Returns the total
 * number of keys moved this call (0 if already migrated or nothing to move).
 */
export function migrateLegacyStorage(): number {
  if (typeof window === "undefined") return 0;
  try {
    if (window.localStorage.getItem(SENTINEL_KEY) === "1") return 0;
    const moved =
      (window.localStorage ? migrateOne(window.localStorage) : 0) +
      (window.sessionStorage ? migrateOne(window.sessionStorage) : 0);
    window.localStorage.setItem(SENTINEL_KEY, "1");
    if (moved > 0 && typeof console !== "undefined") {
      console.info(
        `[motor-agentico] migrated ${moved} legacy claude-os.* storage key${moved === 1 ? "" : "s"}.`,
      );
    }
    return moved;
  } catch {
    // Best-effort — never block app boot on a storage error.
    return 0;
  }
}
