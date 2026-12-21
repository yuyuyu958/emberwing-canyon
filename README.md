# EMBERWING — Golden-Hour Canyon Seaplane

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/yuyuyu958/emberwing-canyon/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/yuyuyu958/emberwing-canyon/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

A complete, offline, single-page flight game: pilot a crimson-and-cream floatplane through a low-poly canyon at golden hour, thread ember rings strung between hot-air balloons, outfly your rival VESPER to the dock, then grease a splashdown on the river runway before the sun goes down.

Every pixel and every sound is generated at runtime by hand-written Canvas 2D and Web Audio code — no libraries, no images, no fonts, no network. The renderer is a small custom software-3D pipeline (perspective projection, depth-sorted painter's pass, procedural sky, fog, water reflections, glow and particle effects), which is why the whole game is a handful of readable classic scripts.

## Controls

| Input | Action |
| --- | --- |
| `Enter` | Start sortie from the title / confirm in menus |
| `W` / `↑` | Throttle up & climb |
| `S` / `↓` | Throttle down & descend |
| `A` `D` / `←` `→` | Bank & turn |
| `Q` / `E` | Rudder |
| `Shift` / `Ctrl` | Fine throttle |
| `Space` | Takeoff assist / air brake |
| `F` | Flaps |
| `B` | Water brake |
| `G` | Drop mail |
| `C` | Camera (chase / cockpit) |
| `M` | Expand canyon map |
| `P` | Photo mode |
| `L` | Language (English / 中文) |
| Mouse drag | Look around |
| `Tab` | Contract board |
| `H` | Hangar |
| `J` | Pilot logbook |
| `O` | Settings |
| `Esc` | Pause in flight / back in menus |
| `↑` `↓` (menus) | Pick a contract on the board |
| `Enter` (debrief) | Fly the next suggested sortie |
| `R` (pause / debrief) | Restart the sortie / fly it again |

Holding **W** (or **↑**) alone is enough to throttle up and lift off from the water in under 4 seconds.

## Features

- **Twelve contracts** across four contract types — Ember Rings, Mesa Mail, Splashdown and Rival Race — with per-contract weather, wind, start/end docks, par times, three-star ratings and **gold/silver/bronze medal tiers** per contract. The final contract is a **night-return leg** that finishes at a lantern-lit Coyote Bluff dock.
- **Ember Grand Prix**: a timed checkpoint race reachable from the contract board (🏆 button or `G` on title/board) against VESPER's ghost plane — seven glowing rings across the whole canyon, live split-time deltas and checkpoint progress in a dedicated HUD strip, ghost-split events, and a gold/silver/bronze podium with cash prizes in the Flight Recorder debrief.
- **Thermal columns**: rising ember spirals (glowing base + helical ember column) visibly mark each thermal; riding one gives real lift, earns riding cash shown live in the HUD, pays out as a separate debrief row and unlocks the **Ember Rider** feat.
- **Canyon Festival Day**: deterministic festival days (and contracts 5 & 11) string bunting across the canyon, launch a low balloon parade along the river and place optional **gold festival bonus rings** that pay cash and trigger achievement toasts.
- **Tiered hangar upgrade shop**: three upgrade tracks — **Engine Tuning**, **Float Reinforcement** and **Aero Paint** — each with **three priced tiers** (9 upgrades total) and real flight-model effects (+10% thrust per tier, +12% sink margin per tier, −5% drag per tier), shown alongside a live build summary.
- **Story radio chapters**: five short EN/ZH radio chapters delivered between contracts, with in-flight HUD subtitles and a transcript panel on the debrief beside the latest logbook entry.
- **Achievement toasts**: six persistent achievements (first flight, ring streak, festival ring, photo postcard, night return, feather splash) unlock live with gold toast banners and a chime.
- **Daily contract**: one deterministic contract each day pays a +50% bonus once, is surfaced on the title and board, and marks itself done in the save.
- **Pilot logbook** (`J`): career summary, per-contract medal cabinet and a rolling flight log of recent sorties with grade, medal, pay and time.
- **Squall events**: warned gust fronts cross the canyon with crosswind, vertical gusts and turbulence; HUD banners and toasts count down the warning and announce the all-clear.
- **Photo bonus moments**: scenic landmark windows along each route reward pressing `P` in the right place with a cash bonus, HUD prompt, sparkle burst and debrief event.
- **Career progression**: earn pay from contract fee, time bonus, splashdown grade, streak multiplier, daily bonus, feats and hidden objectives; unlock later contracts as you complete earlier ones and climb six pilot ranks.
- **Splashdown grading**: glideslope, centerline, airspeed, sink rate and spray are scored into an S–D grade, shown on a full Flight Recorder debrief with route trace, altitude/speed profile, pay breakdown, medal, feat unlocks and event timeline.
- **Five refits** in the hangar — long-range tanks, tuned engine, reinforced floats, dock lamps (lights the approach and widens the gate assist) and vario — plus the three-tier upgrade shop above and **four liveries** (Sunset, Crimson, Teal, Storm).
- **Eleven feats** with cash bonuses (first sortie, streak, feather landing, thermal, giant ring, postcard, dust, slalom, collector, ace, updraft riding).
- **Living golden-hour canyon**: layered strata with warm rim light, distant mesas, glowing layered clouds, river sun-glitter, low mist, birds, campfires, drifting embers, wingtip vapour trails, dock crew/crates/lanterns, a lit buoy lane with reflections, waterfall mist puffs and rooster-tail spray on low passes — all regenerated from a seed and framed by a close chase camera with prop-blur and speed lines.
- **Rival pilot VESPER** races the same route beside you in a dark floatplane, with an on-screen gap meter and taunting radio lines triggered by the race situation.
- **Flight model**: throttle/rpm, airspeed, lift, flaps, fuel burn, engine temperature and airframe wear, with damage that must be repaired in the hangar.
- **Two languages** (English and 简体中文) toggled live with `L`, plus difficulty presets, HUD scale, volume, mute and invert-pitch settings; all new title, HUD, logbook and event strings are translated.
- **Auto-save** of career progress, refits, liveries, feats, daily contract, logbook and settings to local storage.
- **Built-in self-test**: open `?test=enter` to run a headless-friendly check that titles, enters flight, holds `ArrowUp` alone to take off, toggles every screen/camera/map/pause/language, verifies the logbook/daily/photo-moment systems, buys all three first-tier upgrades and checks their real effects, collects a festival bonus ring, checks radio chapters, the final night-return weather switch, achievement unlocks and logbook/radio debrief rendering, verifies the Ember Grand Prix (seven gates, rival, ghost splits, podium prize, board entry and live start) and thermal-column lift/cash/feat scoring, then simulates a crash scenario, writing the result JSON into `#test-result`.
- **Staged screenshot scenes**: `?shot=title`, `?shot=flight`, `?shot=landing`, `?shot=debrief` (plus `?shot=hangar`; add `&lang=zh` for Chinese).

## Screenshots

| | |
| --- | --- |
| ![Title](screenshots/1-title.jpg) | ![Flight](screenshots/2-flight.jpg) |
| ![Landing](screenshots/3-landing.jpg) | ![Debrief](screenshots/4-debrief.jpg) |

## Run it

No build step and no dependencies. Because the page is plain static files, you can open `game/index.html` directly in a desktop browser (it works from `file://`), or serve it locally:

```sh
node serve.ts
# then open http://localhost:8080
```

`serve.ts` is a tiny Node 22 static server for `game/`; pass `--port 9000` to change the port. Any static file server pointed at `game/` works just as well.

Handy URLs:

- `game/index.html?test=enter` — built-in self-test (read `#test-result`)
- `game/index.html?shot=hangar` / `?shot=flight` / `?shot=landing` / `?shot=debrief` — staged showcase scenes (`?shot=title` also works)
- `game/index.html?lang=zh` — start in Chinese

## Project layout

```
game/
  index.html          page shell, canvas stage and all interface CSS
  src/
    i18n.js           English / Chinese string table and lookup (new v3 strings included)
    world.js          seeded canyon terrain, river, docks and landmarks
    plane-model.js    procedural seaplane geometry, liveries and palette
    flight-model.js   flight, fuel, engine, damage and water physics
    missions.js       contracts, festival rings, night return, radio, upgrades, achievements, feats, save
    audio.js          Web Audio engine, wind, water and UI sound synthesis
    renderer.js       software-3D scene renderer, festival bunting/parade, lantern docks, sky, water and particles
    hud.js            in-flight instrument panel, map, minimap and prompts
    ui.js             title, board, tiered upgrade hangar, logbook, settings, pause, debrief
    main.js           boot, input, game loop, staged shots (incl. hangar) and self-test
screenshots/          four 1280x720 JPEG captures
shots.json            the ?shot= queries that produce the screenshots
```

## How it is verified

- `node --check game/src/*.js` passes for every script.
- Headless Chromium on `file://.../game/index.html?test=enter` reports `title: TEST-PASS`, `errors: []`, `airborne: true`, `liftoffT` well under 10 s, and all new v3 checks (upgrades, festival ring, radio, night return, achievements, debrief logbook/radio) passing.
- `MAKEFUN_OUTPUT_DIR=out node main.ts` packages `game/`, `screenshots/` and `dossier.json`.

The game contains no `http://` or `https://` references and makes no network requests.
