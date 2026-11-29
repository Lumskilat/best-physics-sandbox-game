// Emberworks Foundry — entrypoint for the make.fun bounty.
// Node 22, standard library only. Copies game/ and screenshots/ from beside
// this file into the output directory, then writes dossier.json there using
// the kit's buildDossier. Deterministic: two runs write identical bytes.
//
//   MAKEFUN_OUTPUT_DIR=/output node main.ts
//   (without the variable, /output is used)
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message) {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

// Refusal reporting: if the dossier builder rejects the input, print every
// refusal in full (limit, message, fix hint) and exit non-zero, so a bad
// entry never silently passes as a good one.
function reportRefusal(err) {
  const lines = ['dossier refused:'];
  lines.push(`  message: ${err.message}`);
  if (err.limit) lines.push(`  limit: ${err.limit}`);
  if (err.check) lines.push(`  check: ${err.check}`);
  if (err.fix) lines.push(`  fix: ${err.fix}`);
  if (Array.isArray(err.checks)) {
    for (const c of err.checks) {
      lines.push(`  - ${c.check ?? c.name ?? 'check'}: ${c.status ?? ''} ${c.reason ?? c.message ?? ''}`);
      if (c.fix) lines.push(`    fix: ${c.fix}`);
    }
  }
  console.error(lines.join('\n'));
  process.exit(1);
}

function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');
  const gameSrc = join(here, 'game');
  const shotsSrc = join(here, 'screenshots');

  if (!existsSync(gameSrc) || !statSync(gameSrc).isDirectory()) {
    fail('game/ is missing next to main.ts');
  }
  if (!existsSync(join(gameSrc, 'index.html'))) {
    fail('game/index.html is missing');
  }

  // Start from a clean output directory so stale files cannot leak in.
  // The grader runs on a read-only filesystem with /output as a mount:
  // removing /output itself fails (rmdir needs write on its parent /),
  // which is exactly how v1 and v2 failed run_completes with exit 1.
  // So clear only the directory's contents and keep the directory.
  mkdirSync(outDir, { recursive: true });
  for (const entry of readdirSync(outDir)) {
    rmSync(join(outDir, entry), { recursive: true, force: true });
  }

  // Copy the playable game and the screenshots, preserving names and order.
  cpSync(gameSrc, join(outDir, 'game'), { recursive: true });
  if (existsSync(shotsSrc) && readdirSync(shotsSrc).length > 0) {
    cpSync(shotsSrc, join(outDir, 'screenshots'), { recursive: true });
  } else {
    mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  }

  let dossier;
  try {
    dossier = buildDossier(outDir, CAPS);
  } catch (err) {
    if (err instanceof DossierError) reportRefusal(err);
    throw err;
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`wrote ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
}

main();
