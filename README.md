# Flight Log · Dhiraj J S (WebGPU and physics edition)

The high-fidelity version of the playable portfolio. Fly a drone over a low-poly island; each of the seven
landing pads opens one section (About, UAV work, Projects, RF & Space, Achievements, Certifications, Contact).
"Classic view" shows the same content as a normal page. The lighter WebGL version is in `../portfolio`.

Plain HTML, CSS and JavaScript. No build step, no asset files: every model, texture and sound is generated in code.

## What is in it

- **Rendering:** three.js 0.187 `WebGPURenderer` with node (TSL) materials. Falls back to WebGL 2 by itself;
  add `?webgl` to the URL to force it. Physically based materials, environment lighting from the sky,
  soft shadows, bloom, tilt-shift focus, ambient occlusion on Ultra, adaptive resolution.
- **Physics:** Rapier rigid bodies at 120 Hz. The drone is a real rigid body with a flight controller on top:
  thrust acts along the airframe, so it has to lean to move. Terrain, buildings, trees, gates and rocks all collide.
  Crates, cones, the soccer ball and the payload (on a rope joint) are loose bodies; prop wash blows them about.
- **Sound:** Web Audio, all synthesised. Four motors that follow their own outputs, prop wash, wind, sea,
  birds, impacts, ESC arming tones, chimes. Optional ground-station voice.
- **World:** about 900 trees in level-of-detail chunks, 150,000 grass blades on the GPU (wind, and flattened
  under the drone), birds that scatter, clouds that part when you fly through them, a lighthouse and wind turbines.
- **Help while flying:** a chip in the top-right corner shows the flight mode and that `M` switches it, and a
  north-up minimap shows the island, the pads (numbered, pinned to the rim when off the map), the next gate,
  uncollected signals and the payload drop zone. In Easy mode the drone lines up with the height of the next gate,
  a signal, the payload or its drop zone as you approach it; the race loop runs through a cleared corridor.
- **Games:** Gate Run, Maze Run (drive the line follower, or press X to watch it run the left-hand rule, reduce the
  dead ends and replay the shortest path), Payload Drop, Drone Soccer, crate stacks, 24 signals, 13 achievements.

## Controls

Press `P` (or Select on a gamepad) in the game for the full list.

| | Keyboard | Gamepad (Mode 2) |
| --- | --- | --- |
| Easy mode | `W` `S` forward, `A` `D` turn, `Q` `E` slide | left stick |
| Pilot / Acro | `W` `S` throttle, `A` `D` yaw, arrows pitch and roll | left: throttle, yaw · right: pitch, roll |
| Look around | `I` `J` `K` `L` | D-pad (right stick in Easy) |
| Arm / disarm | `R` | Start |
| Flight mode | `M` (Easy, Pilot, Acro) | Y |
| Action | `Space` | A |
| Home | `H` | X |
| Menu | `P` | Select |

## Files

| File | What it is |
| --- | --- |
| `index.html` | All the content (the classic view), the game shell and the import map. |
| `style.css`, `site.js` | Styles; view switching and scroll effects for the classic view. |
| `js/terrain.js` | Layout and terrain maths shared by everything. |
| `js/physics.js`, `js/flight.js` | Rapier wrapper; the drone's flight controller. |
| `js/audio.js` | Synthesised sound. |
| `js/textures.js`, `js/kit.js` | Procedural textures; the modelling kit (merged geometry batches, materials). |
| `js/model-drone.js`, `js/nature.js`, `js/places-a.js`, `js/places-b.js` | The models. |
| `js/world.js`, `js/extras.js` | Assembling the island; mini-games, grass, clouds, birds. |
| `js/game.js` | Input, game states, mini-game logic, HUD, render loop. |
| `404.html` | Custom "waypoint not found" page. |

Loaded from CDNs at run time: three.js 0.187 and Rapier 0.19.3 (jsDelivr), and Google Fonts.

## Run locally

```bash
python -m http.server 8766
```

Then open http://localhost:8766. Opening `index.html` straight from disk does not work, because ES modules need a server.

## Host on GitHub Pages

The folder is ready as it is: `index.html` at the root, relative paths only, `.nojekyll`, a custom `404.html`,
and a `?v=` number on every script and stylesheet link so visitors get the new files after an update
(raise the number when you change them).

Push this folder's contents to a public repository, then Settings, Pages, "Deploy from a branch", `main`, `/ (root)`.
All paths are relative, so it works as a user site or a project site.
