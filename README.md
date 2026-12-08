# Turfstorm

Floodlit eleven-a-side football in the browser. Two invented clubs, a broadcast camera, a crowd
that reacts to every chance, and a full match with a clock, half-time and a full-time report.

Everything is static files under `game/`: open `game/index.html` through any static server
(`node serve.ts`, then http://localhost:8080). No build step, no network, no libraries; all sound
is synthesised with Web Audio.

## Controls

| Key | Attacking | Defending |
| --- | --- | --- |
| WASD / Arrows | Run | Run |
| Shift | Sprint (drains stamina) | Sprint |
| Mouse | Aim passes and shots | Aim slides |
| J / Left click | Pass (hold for pace) | Standing tackle |
| K / Right click | Shoot (hold to strike harder; full power rises) | Sliding tackle |
| L / Space | Through ball (tap) or lofted ball (hold) | |
| E | | Switch to the player nearest the ball |
| Q (hold) | | A teammate presses the ball carrier |
| 1 / 2 / 3 | Deep Block / Balanced / High Press | |
| P / Esc, M | Pause, mute | |

## How it plays

- 4-4-2 shape that shifts with the ball; forwards and wingers keep making runs.
- The computer weighs shots, short passes, through balls, crosses and dribbles every few tenths of
  a second; its defenders press goal-side and tackle.
- Stamina: sprinting drains it, tired players are slower and kick less accurately. High Press wins
  the ball back sooner but runs your team down.
- Ball physics with height, bounce, curl, posts and crossbar; goalkeepers dive, catch and parry.
- Throw-ins, corners, goal kicks, free kicks after a foul from a late slide, half-time with ends
  changed, stoppage time while the ball is in a box, and a full-time report.

## Code layout

- `game/src/match.js` rules and phases; `ball.js` physics; `player.js` movement and stamina
- `team-ai.js`, `goalkeeper.js`, `formation.js`, `kicks.js` the football brain
- `human-control.js`, `input.js` keyboard and mouse
- `camera.js`, `render-*.js`, `hud.js`, `menus.js`, `effects.js` drawing
- `crowd.js`, `audio.js` atmosphere
- `shots.js` the deterministic scenes behind the screenshots (`?shot=play|goal|kickoff|end`)

MIT licence.
