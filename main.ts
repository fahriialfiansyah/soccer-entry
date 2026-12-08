// Hands in Turfstorm (Node 22, standard library only). The game is the static site in game/,
// played offline in a desktop browser; the screenshots in screenshots/ are renders of its own
// ?shot= scenes. This program copies both to /output (or MAKEFUN_OUTPUT_DIR when run locally)
// and writes dossier.json with the vendored make.fun library, so the same repository always
// produces the same bytes.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The scorer's limits: text for the judge, screenshot count and size, and the size of game/. */
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Copies one top-level folder of the repository into the output directory. */
function copyFolder(name: string): void {
  cpSync(join(repoRoot, name), join(outputDir, name), { recursive: true });
}

/** Lists the screenshots that will be handed in, with their sizes, for the local log. */
function describeScreenshots(): string {
  const dir = join(repoRoot, 'screenshots');
  return readdirSync(dir)
    .filter((name) => !name.startsWith('.'))
    .sort()
    .map((name) => `${name} (${statSync(join(dir, name)).size} bytes)`)
    .join(', ');
}

mkdirSync(outputDir, { recursive: true });
copyFolder('game');
copyFolder('screenshots');

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
  if (process.env.MAKEFUN_OUTPUT_DIR) console.log(`dossier.json written; screenshots: ${describeScreenshots()}`);
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(`main.ts: no dossier.json written: ${error.message}`);
  process.exitCode = 1;
}
