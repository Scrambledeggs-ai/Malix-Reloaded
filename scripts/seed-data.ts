#!/usr/bin/env bun
// Seed live-data.json from the example file when it doesn't exist yet.
// Replaces the old POSIX one-liner (`test -f … || cp …`) in package.json so
// the dev/build scripts work identically on macOS, Windows and Linux —
// Bun Shell on Windows doesn't guarantee `test`/`cp` builtins.
import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const dataDir = join(import.meta.dir, "..", "src", "data");
const target = join(dataDir, "live-data.json");
const example = join(dataDir, "live-data.example.json");

if (!existsSync(target)) {
  copyFileSync(example, target);
  console.log("[seed-data] live-data.json creado desde live-data.example.json");
}
