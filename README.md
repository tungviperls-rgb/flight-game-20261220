[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/tungviperls-rgb/flight-game-20261220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/tungviperls-rgb/flight-game-20261220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# Red Mesa Canyon Run

A midday desert-canyon flight game that runs in any desktop browser from static
files — no network, no build step, no dependencies. Thread **10 gold gates** down
a winding red-rock canyon above a turquoise river, then climb out and grease the
landing at the plateau airstrip for the bonus.

![Chase view down the canyon toward Gate 1](screenshots/shot-1-chase-canyon-gate.png)
![Cockpit view with lit instruments](screenshots/shot-2-cockpit-instruments.png)
![High over the mesas toward the airstrip](screenshots/shot-3-mesa-airstrip.png)
![Low banking run through the gates](screenshots/shot-4-banking-gates.png)

## The world

- A procedurally carved canyon: strata-banded cliffs, flat-topped mesas, sand
  bars and a turquoise river that the gate course follows north.
- Saguaro cacti, boulders, drifting cumulus and a striped hot-air balloon over
  the plateau; a marked airstrip with hangars, windsock and edge lights.
- Two cameras: a chase view with a detailed red-and-white plane (canopy, pilot,
  nav lights, prop blur, ground shadow) and a cockpit view with lit ALT / SPD /
  HDG gauges, stall and gate lamps, yoke and engine cowling.
- Full HUD: altitude / speed / heading readouts, compass tape, minimap with the
  river, gates and airstrip, throttle bar, score, gate count, timer and a
  next-gate target marker with distance.

## How to play

Open `game/index.html` in a desktop browser (or `node main.ts --serve`, then
visit `http://localhost:8123/game/`). Click or press Enter to fly.

| Key | Action |
| --- | --- |
| ↑ ↓ | pitch (push / pull) |
| ← → or A / D | bank left / right |
| Mouse | steer toward the pointer |
| W / S | throttle up / down |
| C | chase ⇄ cockpit camera |
| R | reset to the canyon mouth |

Scoring: +500 per gate, +1000 for a slow, flat touchdown on the airstrip.
Watch the stall warning below ~74 kt, and mind the canyon walls.

## Layout

- `main.ts` — Node 22+ entrypoint: verifies the bundle, optionally serves it.
- `game/index.html` — page shell and start overlay.
- `game/src/world.js` — canyon/river terrain model, gate course, props.
- `game/src/game.js` — flight physics, cameras, software 3D renderer, HUD.
- `screenshots/` — 1280×720 captures from the real game (`?shot=1..4` presets,
  see `shots.json`).
- `vendor/makefun-game.ts` — make.fun starter vendor file.

Built for the make.fun bounty **Make the best flight game**:
https://make.fun/bounty/best-flight-game-20261220-1200

## License

MIT — see `LICENSE`.
