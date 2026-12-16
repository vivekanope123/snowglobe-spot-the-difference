// SHAKE THE GLOBE: tilt it and everything slides downhill except the
// one thing the culprit glued down — then name them from their
// footprints. 24 scenes, 6 globes, 6 suspects.
//
// Entrypoint for the make.fun hand-in. The playable game is the static
// site under game/ (no build step, no network). Running this file
// copies game/ and screenshots/ into the output folder and writes the
// dossier the judge reads, using the kit's vendored library.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//   node serve.ts        # then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

// Resolve everything relative to this file, wherever it is run from.
const here = fileURLToPath(new URL('.', import.meta.url));
const destination = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(destination, { recursive: true });
cpSync(join(here, 'game'), join(destination, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(destination, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(destination, limits);
  writeFileSync(join(destination, 'dossier.json'), dossier);
  console.log('SHAKE THE GLOBE handed in: game/ + screenshots/ copied, dossier.json is ' +
    dossier.length + ' bytes.');
} catch (problem) {
  if (problem instanceof DossierError) {
    console.error('Dossier refused: ' + problem.message);
    process.exitCode = 1;
  } else {
    throw problem;
  }
}
