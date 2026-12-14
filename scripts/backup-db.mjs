// Dec 14, 2026 (audit batch 9): a full, checked backup of the live database in one command.
//   node scripts/backup-db.mjs          (from the site folder; needs .cf-deploy.env)
// 1. Exports staghunt-auth to backups/<date>-full.sql (backups/ is not in git: it holds members' data).
// 2. Restores that file into a throwaway SQLite copy.
// 3. Compares the row count of every table with the live database (counts only; no rows are read out).
// Reads the live database, never writes to it. Takes about a minute.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const env = { ...process.env };
for (const line of fs.readFileSync(".cf-deploy.env", "utf8").split("\n")) {
  const m = line.match(/^\s*(?:export\s+)?([A-Z_]+)=["']?([^"'\n]*)["']?/);
  if (m) env[m[1]] = m[2];
}
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { env, timeout: 240_000, ...opts }).toString();
const day = new Date().toISOString().slice(0, 10);
const file = `backups/${day}-full.sql`;

console.log(`1/3 Exporting the live database to ${file}...`);
run("npx", ["wrangler", "d1", "export", "staghunt-auth", "--remote", "--output", file], { stdio: ["ignore", "pipe", "ignore"] });

console.log("2/3 Restoring it into a throwaway copy...");
const db = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sh-restore-")), "restore.db");
run("sqlite3", [db], { input: fs.readFileSync(file) });
const tabs = run("sqlite3", [db, "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name"]).trim().split("\n");
const last = run("sqlite3", [db, "SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1"]).trim();

console.log("3/3 Comparing every table with the live database...");
const q = "SELECT " + tabs.map((t) => `(SELECT COUNT(*) FROM "${t}") AS "${t}"`).join(",");
const L = JSON.parse(run("sqlite3", ["-json", db, q]))[0];
const R = JSON.parse(run("npx", ["wrangler", "d1", "execute", "staghunt-auth", "--remote", "--json", "--command", q], { stdio: ["ignore", "pipe", "ignore"] }))[0].results[0];
fs.rmSync(path.dirname(db), { recursive: true, force: true });
// rate_limits, sessions and page_views change by the minute, so a small gap there is normal.
const busy = new Set(["rate_limits", "sessions", "page_views", "login_codes", "webauthn_challenges"]);
const diff = tabs.filter((t) => L[t] !== R[t]);
const real = diff.filter((t) => !busy.has(t));
const rows = Object.values(L).reduce((a, b) => a + b, 0);
console.log(`\n${file}: ${(fs.statSync(file).size / 1e6).toFixed(1)} MB, ${tabs.length} tables, ${rows} rows, up to migration ${last}.`);
if (diff.length) console.log("Changed since the export:", diff.map((t) => `${t} ${L[t]} vs live ${R[t]}`).join(", "));
console.log(real.length ? "CHECK: some tables differ from live; run it again." : "Restores cleanly and matches the live database.");
process.exit(real.length ? 1 : 0);
