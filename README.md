# skyward-archipelago

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/lings-andreycho/skyward-archipelago/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/lings-andreycho/skyward-archipelago/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Skyward Archipelago — Ring Runner**: an original offline flight game. Thread
8 golden rings over emerald islands, harbours, pine forests and cloud stairs,
then drop the gear and grease the landing on the home runway. Chase and
cockpit cameras, a lit instrument panel, compass tape, stall and terrain
warnings, three difficulties with crosswind, synthesized engine/wind sound —
zero network requests, zero libraries.

## Play it

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
node serve.ts
# then open http://localhost:8080
```

Hand in / rebuild the dossier (Node 22.18+):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How it flies

- **← →** roll (banked turns), **↑** climb, **↓** descend, **W / S** throttle,
  **B** air brake — or hold the mouse and steer.
- **G** landing gear, **C** cockpit/chase camera, **P** pause, **M** mute,
  **R** restart, **1/2/3** difficulty (Cadet calm, Pilot sea breeze, Ace gusty).
- The flight model is arcade-honest: climbing bleeds speed, slow flight stalls
  and drops the nose, gear adds drag, and ground effect cushions the flare.
- Centre-of-ring passes, a greased touchdown and a fast tour earn bonuses;
  the cup grade runs D to S. Touch down early if you like — but the rings
  still count, so take off again and finish the course.

## Layout

- `game/index.html` + `game/css/style.css` — the shell
- `game/js/world.js` — deterministic archipelago: terrain, runway, ring course, props
- `game/js/render.js` — projected terrain/sea/rings, the aircraft, cockpit gauges, HUD
- `game/js/main.js` — flight model, mission logic, input, title/end screens, screenshot states
- `game/js/audio.js` — synthesized engine, wind and chimes (WebAudio, no files)
- `main.ts` + `vendor/makefun-game.ts` — the make.fun hand-in program
- `screenshots/` — flight, title, ring and landing, rendered by the game itself

Built for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200). MIT licensed.
