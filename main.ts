// A working best-game-01 entry (Node 22, standard library only): the game is this directory's
// game/ folder, plain static files a desktop browser loads offline (game/index.html and its ES
// modules, no library and no network request), and the program hands it in. It copies game/ and
// screenshots/ from beside this file to /output and writes /output/dossier.json, the summary the
// judge reads, with the vendored make.fun library. A starting point, not a winner: Block Dodger, a
// plain 2D canvas game where a paddle dodges falling blocks and catches coins, with a title screen,
// score, lives and levels, game over and restart, flat colours and no sound. Build your own game
// (any genre, any library you vendor under game/, or none), put your 3 or 4 PNG or JPEG screenshots
// in screenshots/ (the first by name is the cover) and run it.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Pre-flight check, written for this entry: look inside the bundle before
// handing it over, so a missing game file or an empty screenshots folder is
// caught here with a plain message instead of failing quietly at the judge.
import { readdirSync, statSync } from 'node:fs';

function walkBundleFiles(dir: string, base: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = join(base, name);
    if (statSync(full).isDirectory()) found.push(...walkBundleFiles(full, rel));
    else found.push(rel);
  }
  return found;
}

function checkBundleReady(): void {
  const gameDir = join(here, 'game');
  const needed = ['index.html', join('src', 'main.js')];
  for (const rel of needed) {
    if (!existsSync(join(gameDir, rel))) {
      throw new Error(`Ridgeline Courier bundle is incomplete: game/${rel} is missing.`);
    }
  }
  const shotsDir = join(here, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((n) => /\.(png|jpe?g)$/i.test(n))
    : [];
  if (shots.length === 0) {
    throw new Error('Ridgeline Courier bundle is incomplete: screenshots/ holds no PNG or JPEG.');
  }
  const files = walkBundleFiles(gameDir, 'game');
  const bytes = files.reduce((sum, rel) => sum + statSync(join(here, rel)).size, 0);
  console.log(`pre-flight: ${files.length} game files, ${bytes} bytes, ${shots.length} screenshots`);
}

checkBundleReady();

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

// Packaging report: confirm the dossier the judge reads actually landed in
// the output folder and say where the finished bundle lives, so a run ends
// with proof instead of silence.
const dossierPath = join(out, 'dossier.json');
const dossierBytes = statSync(dossierPath).size;
const packedGame = join(out, 'game', 'index.html');
if (!existsSync(packedGame)) {
  throw new Error('Packaging failed: game/index.html did not reach the output folder.');
}
console.log(`packed: ${out} (dossier.json ${dossierBytes} bytes, game/index.html present)`);
