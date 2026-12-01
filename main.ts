// Ashenwood entry builder (Node 22, standard library only).
//
// The game is the static files under game/ beside this file: a desktop
// browser opens game/index.html and plays it with no network at all. This
// program is the handoff: it copies game/ and screenshots/ into the output
// directory and writes dossier.json there, the summary the judge reads,
// built with the vendored make.fun library.
//
// Run it from this directory:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
// Inside the grader the output directory is /output, so when the variable
// is absent that path is used. The program only writes inside the output
// directory and only reads beside itself, and it writes the same bytes on
// every run: copying is recursive and the dossier is deterministic.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const sourceDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(sourceDir, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(sourceDir, 'screenshots'))) {
  cpSync(join(sourceDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// The caps mirror the scorer's own gates, so an entry this builder accepts
// is one the scorer accepts too: at most 4 screenshots of 256 KiB each, at
// most 993 files and 48 MiB under game/, no game path over 1000 bytes, and
// the dossier itself under the text cap.
writeFileSync(
  join(outputDir, 'dossier.json'),
  buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
