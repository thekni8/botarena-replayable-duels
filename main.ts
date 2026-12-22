// BotArena entry builder (Node 22+, standard library only).
// Copies game/ and screenshots/ beside this file into the output
// directory (MAKEFUN_OUTPUT_DIR, default /output) and writes
// dossier.json there using the vendored make.fun library, under the
// scorer's caps. Run locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  console.log(`BotArena: game/, screenshots/ and dossier.json written to ${outDir}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`BotArena: dossier refused — ${err.message}`);
    console.error('Check caps: <=4 screenshots, each <=262144 bytes; game/ <=993 files, <=50331648 bytes, paths <=1000 bytes.');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
