// EMBERWING — Golden-Hour Canyon Seaplane: hand-in entrypoint (customized for this entry).
//
// The game is this directory's game/ folder: plain static files a desktop browser loads offline
// (game/index.html plus ten readable classic scripts under game/src/ — seeded canyon world,
// procedural seaplane model, flight model, contract/sortie logic, Web Audio synth, software-3D
// renderer, HUD, menus, and the boot/input/self-test loop). No library, no bundler, no network.
//
// This program hands the entry in: it copies game/ and screenshots/ from beside this file to
// /output, asks the vendored make.fun library for the dossier (cover, images, capped source
// text), and stamps that dossier with EMBERWING's own metadata (title, tagline, screenshot
// captions, controls, source layout) before writing /output/dossier.json.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
// ---- EMBERWING entry metadata --------------------------------------------------------------------------------
// Authored for this entry: beside the library's cover/images/text fields the judge also gets a short
// dossier banner and structured metadata about what was handed in. Screenshot captions are pulled from
// shots.json at run time so the dossier always describes the four images that were actually shipped.
const EMBERWING = {
  title: 'EMBERWING — Golden-Hour Canyon Seaplane',
  tagline: 'Thread ember rings through a low-poly canyon at golden hour, outfly VESPER and grease a splashdown before sunset.',
  competition: 'best-flight-game-20261220-1200',
  repo: 'yuyuyu958/emberwing-canyon',
  entrypoint: 'game/index.html',
  offline: true,
  controls: 'Enter start · W/↑ throttle + climb · S/↓ throttle down · A/D bank & turn · Q/E rudder · Shift/Ctrl fine throttle · Space takeoff assist / air brake · F flaps · B water brake · G drop mail · C camera · M map · P photo · L language · Tab board · H hangar · J logbook · O settings · Esc pause',
  sourceLayout: [
    'game/index.html — page shell, canvas stage and interface CSS',
    'game/src/i18n.js — English / Chinese string table (contracts, festival, radio, upgrades, achievements)',
    'game/src/world.js — seeded canyon terrain, river, docks and landmarks',
    'game/src/plane-model.js — procedural seaplane geometry, liveries and palettes',
    'game/src/flight-model.js — flight, fuel, engine, damage and water physics',
    'game/src/missions.js — contracts, sortie state machine, festival rings, night return, radio, upgrades, feats, achievements and save',
    'game/src/audio.js — Web Audio engine, wind, water and UI synthesis',
    'game/src/renderer.js — software-3D scene renderer, festival bunting/parade, lantern docks, sky, water and particles',
    'game/src/hud.js — in-flight instruments, map, minimap and prompts',
    'game/src/ui.js — title, contract board, tiered upgrade hangar, logbook, settings, pause and logbook/radio debrief',
    'game/src/main.js — boot, input, game loop, staged shots (title/hangar/flight/landing/debrief) and self-test',
  ],
};

/** Reads the captions from shots.json; returns an empty map if the file is absent or unreadable. */
function screenshotCaptions(): Record<string, string> {
  const captions: Record<string, string> = {};
  try {
    const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8')) as { name?: unknown; title?: unknown; query?: unknown }[];
    for (const shot of shots) {
      if (shot && typeof shot.name === 'string') {
        const title = typeof shot.title === 'string' ? shot.title : '';
        const query = typeof shot.query === 'string' ? shot.query : '';
        captions[shot.name] = query ? `${title} [${query}]` : title;
      }
    }
  } catch {
    // Captions are optional metadata; the dossier still writes cleanly without them.
  }
  return captions;
}

try {
  // Let the vendored library build and validate the dossier first (cover, images, source text).
  const built = JSON.parse(Buffer.from(buildDossier(out, caps)).toString('utf8')) as Record<string, unknown>;
  const images = Array.isArray(built.images) ? (built.images as { name?: unknown }[]) : [];
  const entry = {
    banner: `${EMBERWING.title} — ${EMBERWING.tagline}`,
    ...EMBERWING,
    screenshotCaptions: screenshotCaptions(),
    screenshotFiles: images.map((img) => (typeof img.name === 'string' ? img.name : '')),
  };
  // Compact JSON keeps the stamped dossier within the same byte ballpark as the library's own output.
  writeFileSync(join(out, 'dossier.json'), JSON.stringify({ ...built, entry }), 'utf8');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with the cap it is over, and exit 1. The
  // grader keeps a run's output from you, so a local run (above) is where you read this before you submit.
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: this block is the same in every make.fun game and app kit's main.ts ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each, where buildDossier itself stops at the
 * first: a cap (`dossier cap:`) with the path over it and what was measured, a count or bytes, or another rule a file
 * breaks (`dossier:`). `root` is the directory the kit hands in, game or app. It reads only directory listings and
 * each screenshot's first 8 bytes.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const cap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined => (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  const isDirectory = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listing = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  // The tree, walked as buildDossier walks it: every file, directory and link is an entry, and the files' sizes are summed.
  const treeDir = join(dir, root);
  const maxEntries = cap('max_files') ?? Infinity;
  const maxTreeBytes = cap('max_bytes') ?? Infinity;
  const maxPathBytes = cap('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  if (!isDirectory(treeDir)) found.push(`dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
  else {
    const files: { path: string; bytes: number }[] = [];
    const directories: string[] = [];
    const longPaths: string[] = [];
    // The entries in each directory at the tree's root, at any depth: where a count over the cap comes from.
    const under = new Map<string, number>();
    let entries = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const e of listing(rel === '' ? treeDir : join(treeDir, rel), rel === '' ? `${root}/` : `${root}/${rel}/`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) longPaths.push(`dossier cap: ${root}/${path} is a path of ${n(pathBytes)} bytes (max ${n(maxPathBytes)})`);
        entries++;
        const top = path.split('/')[0]!;
        const st = lstatSync(join(treeDir, path));
        if (st.isDirectory()) {
          directories.push(path);
          stack.push(path);
        } else if (st.isFile()) files.push({ path, bytes: st.size });
        else found.push(`dossier: ${root}/${path} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
        if (rel !== '') under.set(top, (under.get(top) ?? 0) + 1);
      }
    }
    found.push(...longPaths.slice(0, 5));
    if (longPaths.length > 5) found.push(`dossier cap: ... and ${n(longPaths.length - 5)} more paths under ${root}/ over ${n(maxPathBytes)} bytes`);
    if (entries > maxEntries) {
      const most = [...under].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([top, count]) => `${root}/${top}/ (${n(count)})`);
      found.push(`dossier cap: ${root}/ has ${n(entries)} files and directories (max ${n(maxEntries)})${most.length > 0 ? `; the most in ${most.join(', ')}` : ''}`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > maxTreeBytes) {
      const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((f) => `${root}/${f.path} (${n(f.bytes)} bytes)`);
      found.push(`dossier cap: ${root}/'s files come to ${n(total)} bytes (max ${n(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (directories.includes('index.html')) found.push(`dossier: ${root}/index.html is a directory, not the page`);
    else if (index === undefined) found.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`);
    else if (index.bytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: ${root}/index.html is ${n(index.bytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: its plain files whose names do not start with '.', in name order, as buildDossier reads them.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  else {
    const shots = listing(shotsDir, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)}): ${shots.join(', ')}`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }
  return found;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal dossierRefusals finds, then buildDossier's own words. */
function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = dossierRefusals(dir, root, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
