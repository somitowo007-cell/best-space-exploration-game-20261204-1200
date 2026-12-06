// Farreach Survey — hand-in program (Node 22+, standard library only).
//
// The game lives in game/ beside this file: plain static files a desktop browser opens offline
// (game/index.html plus its ES modules, no build step, no network). This program copies game/
// and screenshots/ into /output — or into MAKEFUN_OUTPUT_DIR outside the grader — and writes
// /output/dossier.json with buildDossier from the vendored make.fun library, which is the
// summary the judge reads. The run is deterministic: the same repository writes the same bytes
// on both of the grader's runs. Screenshots are real browser renders of game/ (see shots.json
// for the scenes they are taken from); this program only carries them, it never makes them.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally: node serve.ts   (then open the printed address in a desktop browser)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// Directory this file sits in (the repository root), resolved from the module URL so the
// program works whatever the current working directory is.
const root = fileURLToPath(new URL('.', import.meta.url));
// Where the hand-in goes: /output in the grader, MAKEFUN_OUTPUT_DIR anywhere else.
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty. Only text_max_bytes shapes the dossier bytes; the rest
// make this program refuse exactly what the scorer would refuse (too many or too large
// screenshots, too many game files, too many game bytes, an over-long game path).
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(root, 'screenshots'))) {
  cpSync(join(root, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('main.ts: dossier.json written to ' + out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier names the first thing it refused; print it plainly and fail, so a local run
  // shows what to fix before submitting (the grader keeps a run's output from the entrant).
  console.error('main.ts: no dossier.json written: ' + err.message);
  process.exitCode = 1;
}
