// Token Radar entry point (Node 22, standard library only).
//
// Reads the sealed snapshot, scores every pre-token protocol with the
// radar-2 model in lib/model.ts, and writes the submission output:
//   board.json    the ranked board the gate checks
//   data.js       the same board, shaped for the dashboard
//   dashboard/    the static page (index.html, app.css, app.js)
//   screenshots/  board, detail and filtered views
//   dossier.json  the summary the judge reads, written last because the
//                 scorer rebuilds it from /output and compares bytes
//
// In the grader's container the snapshot is mounted at /input and the
// output goes to /output. Locally, point --input at a snapshot file or
// directory and set MAKEFUN_OUTPUT_DIR (or pass --output):
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));

// Caps from reference/gate.json: the text cap shapes the dossier bytes,
// the rest are refusal limits the entry must stay inside.
const DOSSIER_CAPS = {
  text_max_bytes: 65_536,
  screenshots: { max: 4, max_bytes: 524_288 },
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
};
const SCREENSHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function fail(message: string, code = 1): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(code);
}

/** Read `--name value` or `--name=value` from argv, else the fallback. */
function option(name: string, fallback: string): string {
  const args = process.argv.slice(2);
  const at = args.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < args.length) return args[at + 1]!;
  const inline = args.find((a) => a.startsWith(`--${name}=`));
  return inline === undefined ? fallback : inline.slice(name.length + 3);
}

function snapshotPath(): string {
  const input = option('input', '/input');
  const file = input.endsWith('.json') ? input : join(input, 'snapshot.json');
  if (!existsSync(file)) {
    fail(`no snapshot at ${file}: pass --input <snapshot.json|directory> or mount the sealed /input`, 2);
  }
  return file;
}

/** Copy a directory's regular, non-hidden files; return the names copied. */
function copyDirectory(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const source = join(from, name);
    if (!statSync(source).isFile()) continue;
    copyFileSync(source, join(to, name));
    copied.push(name);
  }
  return copied;
}

function checkScreenshots(names: string[]): void {
  if (names.length < 3) {
    fail(`screenshots/ holds ${names.length} image${names.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`);
  }
  for (const name of names) {
    if (!SCREENSHOT_NAME.test(name)) {
      fail(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
    }
  }
}

function main(): void {
  const snapshot = parseSnapshot(readFileSync(snapshotPath(), 'utf8'));
  const { board, radar } = buildRadar(snapshot);

  const issue = boardIssue(board, snapshot);
  if (issue !== null) fail(`the model wrote a board the gate refuses: ${issue}`);

  const out = option('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
  writeFileSync(join(out, 'data.js'), dataScript(radar));

  const dashboardFiles = copyDirectory(join(repoDir, 'dashboard'), join(out, 'dashboard'));
  const screenshots = copyDirectory(join(repoDir, 'screenshots'), join(out, 'screenshots'));
  checkScreenshots(screenshots);

  // Last, so the dossier describes the finished output directory.
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, DOSSIER_CAPS));

  process.stdout.write(
    `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ` +
      `${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
      `token radar: wrote board.json, data.js, dashboard (${dashboardFiles.length} files), ` +
      `screenshots (${screenshots.length} images) and dossier.json to ${out}\n`,
  );
}

main();
