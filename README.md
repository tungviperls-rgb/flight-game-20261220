# flight-game-20261220

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/tungviperls-rgb/flight-game-20261220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/tungviperls-rgb/flight-game-20261220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# Ember Skies — Golden Hour Ring Run

A complete flight game in the browser: pilot the Ember Kite, a cream-and-crimson
taildragger, over Ember Island at golden hour. Thread glowing rings around the
snow-capped peak, the harbour town and the lighthouse, mind your fuel and hull,
then grease the landing on runway 09 before the light goes.

Three sorties, one island:

- **Golden Hour Ring Run** — 8 rings around the island, then land.
- **Island Mail Run** — low rings over the harbour, lighthouse and hill town.
- **Last Light Landing** — far out over the sea on a quarter tank; reach the
  strip before dark.

The flight model rewards throttle and turn discipline: bank to turn, trade
speed for height, watch for the stall, the overspeed shudder and the fuel
gauge. Landings are graded on centreline, sink rate and arrival speed; combos
pay extra for quick ring-to-ring flying. Chase and cockpit views (the cockpit
has working round gauges, annunciator lamps and a moving yoke), a full HUD with
compass, speed/altitude tapes and a minimap, and procedural engine, wind and
chime audio — no files, no network, no build step.

## Controls

- **Arrows / WASD** — pitch and roll (pull Down/S to climb)
- **Shift / Ctrl** or **mouse wheel** — throttle
- **Hold mouse button and move** — steer with the mouse
- **C** cockpit/chase · **F** flaps · **G** gear · **Space** brake
- **P** pause · **R** restart sortie · **M** mute · **1–3** pick a sortie

## Run it

Serve the `game/` folder with any static HTTP server and open it in desktop
Chrome, for example:

```sh
npx serve game        # or: python3 -m http.server -d game
```

`main.ts` (Node 22) is the make.fun hand-in program: it copies `game/` and
`screenshots/` to the output directory (`MAKEFUN_OUTPUT_DIR`, or `/output` in
the grader) and writes `dossier.json` with the kit's `buildDossier`.

Source layout: `game/src/config.js` (constants and sorties), `terrain.js`
(island heightfield and props), `aircraft.js` (flight model and landing
grades), `render3d.js` (software 3D renderer), `plane-art.js` (the Kite and
cockpit), `hud.js` (HUD and screens), `input.js`, `audio.js`, `main.js`
(game loop and scoring).

Entered on make.fun: https://make.fun/bounty/best-flight-game-20261220-1200
