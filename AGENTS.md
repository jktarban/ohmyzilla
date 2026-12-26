# OhMyZilla project instructions

Keep the public title **OhMyZilla** and use the existing **Phaser Launcher** project (`/Users/pantoygames/OhMyZilla`). **Always test in Phaser Launcher's Game Viewer—never in a separate browser.** Do not publish or upload builds without explicit instructions.

## Core game loop & presentation

- **Instant play (no start menu)**: Boot straight into the 3D cartoon city with Godzilla ready to move and destroy. No title screen or audio settings toggle in the HUD.
- **Always-visible controls**: Keep the bottom control hints visible on desktop (`WASD`, `SPACE`, `CLICK / J`, `Q / E`) and touch controls on mobile/portrait viewports.
- **Responsive Portrait & Landscape**: Adapt camera vertical FOV (`54°` landscape up to `72°` portrait) and distance boost when `aspect < 1`, and stack the top-right HP/Wave meters cleanly in portrait so HUD elements never overlap.
- **Toony, readable typography**: Use bundled local Google Fonts (`assets/fonts/LilitaOne-Regular.ttf` for HUD counters, combo, wave banners, and comic popups; `assets/fonts/Fredoka.ttf` for UI/hints) with `paint-order: stroke fill` so thick dark outlines never eat into letters.
- **Localization**: Keep all UI, controls, wave alerts, enemy names, and comic popups localized across the 11 Poki languages (`en`, `fr`, `it`, `de`, `es`, `tr`, `pt`, `ru`, `zh`, `ja`, `ko`) in `localization.js`, supporting `?lang=xx` locally and `PokiSDK.getLanguage()` in Poki builds.

## 3D voxel art, toon shader & lighting

- **Voxel + Toon Shader** (`voxel-toon.js`): Use merged vertex-colored `BufferGeometry` with a 4-step nearest-neighbor cel-shading `DataTexture` (`[76, 132, 192, 238]`) and inverted-hull outlines (black `#111827` for Zilla, bright red `#ff1e1e` for enemies and enemy rockets).
- **Balanced cartoon lighting** (`game.js`): Use `ACESFilmicToneMapping` (`exposure: 0.88`), soft cool hemisphere fill (`0.45`), warm directional sun (`0.82`), and saturated city palettes so surfaces never blow out to white.
- **Camera occlusion guarantee**: Cast a ray-vs-AABB check from Zilla to the camera to pull the camera in front of blocking walls, plus swap any remaining obstructing building to the shared translucent cutaway material (`opacity: 0.18`) so buildings never hide Zilla.
- **Juicy feedback (eye-friendly)**: Use 3D comic impact starbursts, billowing voxel dust puffs, double shockwave rings, building layer wobble/squash-and-stretch, hitstop, camera shake, FOV punch, and `🔥 COMBO xN` (uncapped, with shrinking timer bar). **Never flash yellow across the full screen**; keep screen flashes to subtle edge vignettes on hurt/heal only.

## Controls & movement

- **Camera-relative movement & climbing** (`game.js`):
  - `WASD` / Arrows / touch joystick move relative to camera yaw (`Q`/`E` or right-drag orbits).
  - Climbing is 100% camera-relative: pushing **into** any wall face climbs up and vaults onto the roof at the top; pushing away climbs down; parallel input sidesteps along the wall in the screen direction pressed.
  - Keep climbing standoff (`wallStandOff = 1.78`) so Zilla's body/snout never clips into walls, and settle Zilla into a steady gripping idle pose when paused mid-wall.
- **Destruction**:
  - **Rooftop stomp** (jump/land on top or press `Space` mid-air to dive-stomp) smashes top layers.
  - **Punch** (`Click` / `J` / `F`) destroys the horizontal building layer at fist height (from ground, mid-air, or while climbing); all layers above collapse downward with gravity and squash on landing.
  - **Ground attack pattern**: Left jab, right jab, then a grounded tail whip. Keep jabs available in the air and on walls.
  - **Tail Slam super**: Only the full super meter can trigger the jumping spin. Zilla whips his tail in midair and damages the area on landing.

## Procedural city, streaming & persistence

- **Infinite chunked city** (`world.js`): Deterministic `48×48` chunks with directional preloading (1 chunk/frame ahead of movement), near-only visibility (`SHOW_DISTANCE`), and automatic far-chunk unloading.
- **Destroyable mountain terraces**: Keep geometry and floor sampling in sync. Save removed terraces per chunk.
- **Special sites**: The airport spans two chunks with a runway, terminal, tower, and destroyable airplanes. Construction lots, military camps, and police stations use persistent building layers and props.
- **Persistent destruction state**: Remember damaged/flattened buildings (`buildingRecords`), destroyed trees (`destroyedTrees`), and destroyed bridges/props (`destroyedProps`) so returning to unloaded chunks restores exact destruction.
- **Varied destroyable structures**: Include skyscrapers, burger restaurants (rooftop burger), donut shops (rooftop donut), city gyms (rooftop dumbbell), hospitals (red cross + helipad), shopping malls (skylight), city halls/museums (columns + golden dome), red steel street overpass bridges, parks (fountains, benches, trees), sidewalk props (bus stops, lamps, hydrants), and moving voxel cars/trucks.
- **Heart drops**: Destroyed buildings randomly drop bouncy, rotating 3D voxel hearts (Red `+20 HP`, rare Golden `+40 HP`) with glow halos and pickup magnetism.

## Enemies, waves & Zilla HP

- **Destruction threshold & 10 recycled archetypes** (`enemies.js`, `voxel-toon.js`):
  - Destroying structures/props fills the `⚡ WAVE` meter; hitting the threshold spawns a wave from 10 pre-pooled, color-tinted enemy archetypes (`CHOPPER`, `SCOUT DRONE`, `MINI TANK`, `MEGA CRAB`, `RIVAL KAIJU`, `STRIKE JET`, `LASER VAN`, `MEGA SPIDER`, `ALIEN UFO`, `MECHA ZILLA`).
  - Enemies spawn far away (`76–92` units) and approach from down the avenues or high skyline (never popping in close), with building collision avoidance and enemy-to-enemy separation.
  - **Flying enemies** swoop low and close (`flyHeight: 3.4–5.2`) so Zilla can jump-punch or jump-smash them easily.
  - **Enemy creatures** (`RIVAL KAIJU`, `MECHA ZILLA`, `MEGA CRAB`, `MEGA SPIDER`) are full Zilla-sized articulated rigs with walk/attack/tail animations and smash through buildings, cars, trees, and props.
  - **Minibosses and Titans**: Existing enlarged bosses are Minibosses. Every tenth wave can spawn a much larger Titan with a distinct attack pattern and a vulnerable recovery window.
- **Projectiles**: 3D red-outlined voxel rockets with flickering thrusters and fiery voxel smoke trails.
  - **Zilla HP & Game Over**: `100 HP` bar with i-frames; hitting `0 HP` plays a brief K.O. tumble and opens the localized toony **GAME OVER!** screen (showing Score, Best, Buildings, Wave) with a **RETRY** button (`Click` / `Space` / `Enter`) that resets HP, score, and waves cleanly.

## Audio & builds

- **Local Stable Audio 3 MLX workflow**: Generate all runtime audio with `/Users/pantoygames/REELS/audio-tools/stable-audio-3/optimized/mlx/sa3` (`--dit sm-music` for subtle looping BGM, `--dit sm-sfx` with `--seconds 1.5` or longer to avoid `same-s` decoder clipping spikes at `1.2s`).
- **Clean mix & polyphony** (`audio.js`): Subtle low-passed BGM (`0.11`) with automatic ducking under big smashes, moderate master gain (`0.68`), short cooldowns and voice caps on `playLayerSmash`, `playStackLand`, and `playEnemyShot` so destruction stays punchy without getting noisy. Reuse the standard smash SFX on the final building layer.
- **Poki & Normal builds**: Use `poki-platform.js`, `tools/build-poki.cjs`, `Build for Poki.command`, and `Build for Normal.command`. Always run `node tools/build-poki.cjs --check` and `node tools/build-poki.cjs --normal --check` after edits so standalone builds remain free of platform SDK references.

## Performance (60 FPS minimum, always — verify on the wired phone)

- **Pool everything, allocate nothing in combat**: debris, dust puffs, shockwave rings, comic starbursts and rocket smoke trails are each ONE `THREE.InstancedMesh` (1 draw call each). Comic text popups use a pre-allocated DOM pool (no `createElement`/`remove` per hit). Never add a per-particle `Mesh` or per-particle material.
- **Share geometry & materials**: cache voxel geometries by key (trees, cars, props, rubble, rides, enemy parts), share outline/toon/flame/halo materials and lake water geometry. Only per-enemy body materials are unique (needed for random tints + hurt flash).
- **No forced reflows**: never read `offsetWidth`/layout in game code; use `pulsePill()` for HUD pops. HUD fills/pills are compositor-layered (`will-change`/`translateZ(0)`).
- **Mobile budget**: no shadow-map pass, DPR starts `0.9` with adaptive drop (floor `0.8`) and recovery, `SHOW_DISTANCE = 52`, max `8` active enemies, lean skyscrapers (6–8 floors), red outlines only on big enemy parts.
- **Local debug menu** (`🛠️`, `#debug-menu` between `<!-- local-debug-start/end -->`): local hosts only, stripped and asserted absent in both release builds. `?fps=1` shows `FPS · enemies · draw calls · update ms · render ms · DPR`; `?stress=1` keeps a crowded fight alive for benchmarking.

## Poki retention and controls

- For every playtest, preserve once-per-gameplay milestones for the first input, movement source (WASD, arrows, joystick), actual movement, attack source (keyboard, mouse, touch), actual attack contact and player-caused building destruction. Keep enemy destruction, stomps and passive damage out of direct attack measurements.
- Record control outcomes at 5, 15 and 30 active seconds and the first gameplay interruption. A pause, blur or hidden tab is an interruption. Use Poki duration data for quits. Track mission, wave, survival, retry and active playtime through six minutes and beyond.
- Verify event timing, deduplication, pause/resume and standalone SDK stripping before packaging. Use fixed labels, avoid raw input streams and player identifiers. Compare under-two-minute exits and six-minute average playtime by device when data is available.

## Git workflow

- After each completed project change, commit the related files on `main` and push to `origin/main`. Keep unrelated workspace changes out of the commit.
