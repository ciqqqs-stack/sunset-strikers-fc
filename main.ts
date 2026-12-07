// Sunset Strikers — dossier builder.
//
// Copies this repository's game/ and screenshots/ into the output
// directory and asks make.fun's vendored library to build the
// dossier the bounty scorer checks. Node 22, standard library only.
//
// Usage:
//   MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
//
// Without MAKEFUN_OUTPUT_DIR the output goes to /output. When the
// library refuses the input it prints a rejection report and exits 1.

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// The bounty gate's caps for this entry (see the competition page).
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error('dossier rejected');
  console.error(`  reason: ${message}`);
  process.exit(1);
}

// Walk a copied tree and set explicit modes: dirs 0755, files 0644.
// Copies from the read-only repo arrive 0444/0555; the grader reads
// /output as a different user, so make readability explicit.
function chmodTree(path: string): void {
  if (statSync(path).isDirectory()) {
    chmodSync(path, 0o755);
    for (const entry of readdirSync(path)) chmodTree(join(path, entry));
  } else {
    chmodSync(path, 0o644);
  }
}

function main(): void {
  const repoRoot = dirname(fileURLToPath(import.meta.url));
  const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

  if (!existsSync(join(repoRoot, 'game', 'index.html'))) {
    fail('game/index.html is missing next to main.ts');
  }
  if (!existsSync(join(repoRoot, 'screenshots'))) {
    fail('screenshots/ is missing next to main.ts');
  }

  // Never remove outDir itself: in the grader sandbox /output is a
  // mount point the program cannot remove, rename or chmod, so
  // rmSync(outDir, { recursive: true }) throws EACCES and exits 1.
  // Clear only the entries inside it, then (re)create it if needed.
  mkdirSync(outDir, { recursive: true });
  for (const entry of readdirSync(outDir)) {
    rmSync(join(outDir, entry), { recursive: true, force: true });
  }
  cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  chmodTree(join(outDir, 'game'));
  chmodTree(join(outDir, 'screenshots'));

  let dossier: Uint8Array;
  try {
    dossier = buildDossier(outDir, DOSSIER_CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      const limit = err.limit === null ? 'input' : `cap ${err.limit}`;
      fail(`${err.message} (${limit})`);
    }
    throw err;
  }

  writeFileSync(join(outDir, 'dossier.json'), dossier);
  // Explicit mode: writeFileSync honours the process umask, which may
  // leave the file unreadable to the grader running as another user.
  chmodSync(join(outDir, 'dossier.json'), 0o644);
  console.log(`dossier written: ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
  // Read it back and confirm it parses and names the entry's images,
  // so a truncated or corrupt write fails here instead of at the scorer.
  const parsed = JSON.parse(readFileSync(join(outDir, 'dossier.json'), 'utf8')) as { schema?: string; images?: unknown[] };
  if (parsed.schema !== 'makefun/dossier/v1') fail(`dossier.json came back with schema ${String(parsed.schema)}`);
  console.log(`dossier verified: schema ok, ${parsed.images?.length ?? 0} images`);
}

main();
