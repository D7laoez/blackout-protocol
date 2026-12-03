# BLACKOUT PROTOCOL

A first-person 3D survival / psychological thriller built for the browser with **TypeScript + Vite + Three.js**.

You wake in **HALCYON-9**, an underground research facility after a global blackout. You have thirty nights, a flashlight, a failing power grid and a voice on Channel 3 that knows more than it should.

All runtime content is embedded in the bundle: facility geometry and UI are generated in code, while the animated Warden model, footsteps/impacts, and concrete roughness map are CC0 assets compiled into the game. Opening the game makes **no `.ogg`, `.glb`, `.jpg` or other asset requests**, so no download-manager window appears.

## Quick start

Requirements: Node.js 18+ (tested on Node 25), a desktop browser with WebGL2.

```bash
cd D:\horor
npm install
npm run dev
# open http://127.0.0.1:5173
```

Production:

```bash
npm run build      # type-check + build to dist/
npm run preview    # serve the production build (http://127.0.0.1:4173)
```

Deploy: upload the contents of `dist/` to any static host (Nginx, GitHub Pages, Netlify, Vercel, S3). `vite.config.ts` uses a relative `base`, so it also works from a subdirectory.

## Controls

| Input | Action |
|---|---|
| W A S D | Move |
| Mouse | Look (click the view to capture the pointer) |
| Shift | Sprint (uses stamina) |
| Ctrl / C | Crouch (quieter, slower) |
| Space | Jump |
| E | Interact / use / open doors |
| F | Toggle flashlight (auto-swaps a battery cell when empty) |
| G | Throw noise decoy |
| H | Use medical kit |
| O | Use oxygen filter |
| 1 | Eat ration |
| I / Tab | Inventory |
| Q | Documents archive |
| M | Facility map |
| Esc | Pause / leave camera feed |

Touch devices: virtual joystick (left), touch-look zone (right), plus Use / Light / Map / Crouch / Run / Jump / Inventory / Docs buttons. Enable under **Settings → Touch Controls** (auto-enabled on mobile user agents).

## Language / اللغة

Open **Settings → Language** and choose **English** or **العربية**. The document switches to RTL, the system font stack switches to an Arabic-capable face, and the menu, HUD, objectives, sector names, settings, pause/death/ending shells and score screens are translated. The choice is stored with the other settings. Story documents, radio dialogue and night prose remain in English in this build.

## Modes

- **Story — 30 nights.** A data-driven campaign that unlocks the facility sector by sector. Objectives range from restoring power and recovering keycards to reading the truth and surviving manhunts. Three endings are gated by real decisions: containment, ascent, and broadcast.
- **Endless Survival.** Five escalating waves, supplies, score, extraction report.
- **Challenges.** Three hand-authored scenarios with timers and scores: *Cold Start*, *Ghost Wing* (alarm = failure), *Last Signal*.

## Systems

- **First-person controller** — acceleration, collision/slide, sprint, crouch, jump, head bob, interaction raycast + proximity assist, flashlight shadows.
- **Survival** — health, stamina, flashlight battery, oxygen in the Deep Level, hunger, fatigue, medkits, rations, filters, decoys.
- **Power grid** — generator fuel, three routed sectors maximum, load shedding, lights and cameras per sector, emergency red vs. work lighting.
- **Stealth AI (Wardens)** — patrol routes that reverse and scan at waypoints, field-of-view vision, line-of-sight, hearing with a listen pause, suspicion, investigation, multi-point search sweeps, pursuit, lost-target search, return to patrol, collision-aware wall sliding, close-range awareness, and a visible/audible attack wind-up before damage.
- **Facility Remembers** — corridor heat spawns new cameras; restores make Wardens faster; doors left open trigger shelter sweeps; destroyed cameras blind surveillance but raise alarms; radio answers/ignores change trust and available endings. The memory is saved in the campaign state.
- **Immersion** — CC0 footstep/door/impact recordings layered with procedural ambience, randomised footsteps per surface, door creak during the swing, electrical light flicker events, radio static, sparking panels, low-health pulse and a hard damage vignette.
- **Persistent save** — versioned IndexedDB save with validation and a localStorage fallback; autosave on new nights/objectives + manual shelter terminal. Door/camera state and lifetime pickups persist.
- **Narrative** — 10 recoverable documents, 2 audio tapes, channel-3 radio decisions, 30 night briefings, 3 endings.
- **Bilingual interface** — English and Arabic UI with RTL layout, translated HUD, objectives, sector names, settings, pause/death/ending shells and score screens. Choose **Settings → Language**. Story documents and radio dialogue remain in English in this build.
- **Security interface** — CCTV terminal with live camera feeds (switch cameras 1–6, Esc to exit), door/terminal interactions.
- **Facility map** — sector schematic, doors, cameras, Wardens and player heading; the hidden observation room only appears after discovery.

## Project layout

```
src/
  core/       Game loop, input, settings, save, procedural audio, event bus
  world/      Level generator, materials/textures, player controller, Warden AI
  systems/    Inventory, survival, power, narrative/objectives
  data/       Documents, tapes, 30 nights, radio, endings, challenges
  ui/         DOM overlays, HUD, panels, map, terminals, endings
  types.ts    Shared contracts
  style.css   Complete cinematic UI
```

## Graphics & performance

Three preset qualities change render resolution, flashlight shadow resolution and the number of active dynamic lights.

- Low: reduced resolution (0.55 cost), 512px flashlight shadow, half of room lights.
- Medium/High: higher resolution and all lights.
- Settings also expose resolution scale, FOV, shadows, head bob, subtitle and touch toggles.

The target is 60 FPS on the specified desktop class; the UI and simulation are resolution independent. Integrated GPUs should use Low/Medium.

## Known limitations

- No firearms or melee combat — the game is built around evasion, light, noise and doors. This is intentional, but it means there is no combat progression tree.
- The six sectors are reused across the 30 nights. Objectives and enemy pressure escalate; level geometry does not grow.
- Campaign saves now persist door open/locked state, broken cameras and lifetime pickup counts. Challenge and Endless runs are not checkpointed; settings are stored separately from campaign data.
- Arabic UI is complete for the interface and objectives; story documents/radio prose are English-only in this build.
- Audio uses a curated CC0 sample bank (20 Kenney recordings) embedded as base64 plus procedural synthesis; the samples load asynchronously and fall back to synthesis if unavailable. The concrete roughness map is an embedded 512px CC0 Poly Haven JPEG. There are no runtime asset downloads.
- The CCTV feed freezes the world while viewing (it is an interface, not a live second render target).
- Mobile support is implemented and the layout is responsive, but pointer gestures were not physically tested on a phone. Touch controls must be enabled manually on desktop.
- All ambience is synthesized; footsteps, doors and impacts are CC0 recordings layered under it. It is functional and reactive but not a mixed commercial soundtrack.
- Procedural visuals reach a coherent industrial-horror look, not AAA photoreal fidelity. Most textures are 256px and generated in code; the floor roughness map is a 512px embedded CC0 image.
- Interface is Arabic/English; story prose and documents are English-only in this build.
- Save slots: one campaign slot plus local best-score records for challenges.

## QA & verification

See [`QA_REPORT.md`](QA_REPORT.md) for the full test matrix, evidence and remaining issues. The game was exercised in a real headless Chrome session against the dev server and the production `dist` build.

Project tracking:

- [`DEVELOPMENT_LOG.md`](DEVELOPMENT_LOG.md) — what changed in each development pass.
- [`BUG_TRACKER.md`](BUG_TRACKER.md) — fixed, open and accepted issues.
- [`ROADMAP.md`](ROADMAP.md) — prioritised next work.

## Screenshots

`screenshots/menu.png`, `screenshots/corridor.png`, `screenshots/medical.png`, `screenshots/bio.png`, `screenshots/security.png`, `screenshots/power.png`.

## Credits

Design and engineering: procedural Three.js game built for this project.

- **Warden model:** rigged werewolf by [Grab3D](https://grab3d.com/), CC0 1.0, optimized to 512px WebP + meshopt and embedded in `src/data/modelBank.ts`.
- **Footsteps, doors and impacts:** CC0 recordings by [Kenney](https://kenney.nl/) (Impact Sounds and RPG Audio packs), embedded in `src/data/audioBank.ts`.
- **Concrete roughness:** CC0 `worn_concrete_floor` from [Poly Haven](https://polyhaven.com/), embedded in `src/data/textureBank.ts`.
- All other audio, facility geometry, UI and procedural textures are generated at runtime.

All facility names, characters and events are fictional.
