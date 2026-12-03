# DEVELOPMENT LOG

## 2026-12-02 — Round 3: gameplay polish, immersion, localisation

Scope: continue the existing project, no rewrite. All work was done headlessly; no desktop windows were opened.

### AI

- Warden attack now has a 0.5 s wind-up: raised arms, eye flare, `onTelegraph` audio, and damage only if the player is still within 1.75 m and visible.
- Patrol routes reverse at endpoints, pause 1.4–4.6 s and scan; point searches generate four points, pause/scan at each, skip unreachable points after 3.2 s, then return to patrol.
- Hearing includes a short listen pause and jittered noise position; close-range awareness (2.2 m with LOS) prevents silent hugging; movement is axis-separated so Wardens slide around corners instead of stopping dead.
- Suspicion is capped so long chases do not accumulate an absurd alert value.

### Immersion

- Added 20 curated **CC0 Kenney** OGG samples: concrete/tile/metal/generic footsteps, door open/close/creak, metal click/latch, swing, hit, heavy impact, pickup, glass. They load asynchronously and fall back to procedural synthesis.
- Footsteps randomise pitch/sample and have a metal jingle layer; doors creak during the swing and are sample-synced; ambient events trigger light flicker, spark, radio static or a distant creak every 32–80 s.
- Added a 1K **CC0 Poly Haven** worn-concrete roughness map to floor materials.
- Low-health pulse on the damage vignette; existing damage flash retained.

### Campaign / UI

- Night 30 `decision` objective now completes on any final choice (reactor/core/elevator). This was a real campaign blocker found by the 30-night audit.
- Arabic/English interface with RTL: menu, HUD, objectives/exact objective strings, sectors, settings, pause, death, ending and challenge-result shells. Language is stored in settings and switches live.
- Fixed duplicate `#screen-menu` when re-rendering after a language switch (`outerHTML` replace + re-query).

### Verification

- Keypad `0000` denied / `0451` granted; keycard B opens Deep Level; CAM_01 broken; save → reload → CONTINUE restores all three.
- Night 30 `n30a.done=true` after `finalChoice('core')`.
- 30-night audit: 70 objectives; every interactive target exists (after fixing `decision`).
- Warden: wind-up then 100 → 85 HP; search index 0 → 1; state returns to patrol.
- Arabic menu/HUD/objective confirmed; English restores; one menu node.
- 20/20 audio buffers decode; 1024×1024 roughness texture loads; zero console errors.
- `tsc --noEmit` clean; `vite build` 751.99 kB (200.38 kB gzip).
- Production preview: menu → Night 1, samples 20, texture 1024, no errors.

### Still open

- Hardware pointer lock, audio audition, mobile gestures, full 30-night manual run, RTX performance.
- Story documents, radio prose and night briefings remain English; only interface/objective localisation is complete.

## 2026-12-02 — Background stabilisation pass

Scope: continue the existing BLACKOUT PROTOCOL project (no rewrite, no engine change, no visual downgrade). All changes were made and tested headlessly in the background.

### Inspected

- `src/core/Game.ts` — mode lifecycle, objectives, save/load, keypad, camera feed, debug API.
- `src/core/Save.ts` — IndexedDB schema, validation, fallback.
- `src/systems/Inventory.ts` — items, documents, recordings, consumption.
- `src/systems/Narrative.ts` — night objectives, auto-completion, endings.
- `src/world/Level.ts` — doors, cameras, power groups, level reset, props.
- `src/world/Enemy.ts` — state machine, LOS, attacks.
- `src/ui/UI.ts` / `src/style.css` — HUD, modals, score presentation.
- `QA_REPORT.md` — remaining risks from the first QA pass.

### Changed

1. **Save schema (backward-compatible)** — added optional `doorStates`, `camerasBroken`, and `collected` fields. `SaveData` version remains 1 so existing saves still load; validation accepts the old shape.
2. **World-state persistence** — `Game.buildSave` captures every door's `open/locked` state and broken camera IDs; `loadGame` re-applies them through `Level.applyDoorState` and `Level.breakCamera(id, silent)`. Restored doors do not emit noise/objectives.
3. **Lifetime pickup tracking** — `Inventory` keeps a `collected` counter, independent of the current inventory. `Narrative.autoComplete` now checks `hasCollected` for `collect` objectives, preventing softlocks after fuel/medkits are consumed.
4. **Enemy attack geometry** — chase attacks require line of sight to the player, so Wardens can no longer hit through thin walls/closed doors.
5. **Arcade HUD** — Endless and Challenge score is now rendered under the sector label; hidden in story mode.
6. **Memory cleanup** — facility-memory cameras are disposed (geometry + unique lens material) when the level resets.
7. **Docs** — updated `README.md`, `QA_REPORT.md`; added this log, `BUG_TRACKER.md`, `ROADMAP.md`.

### Verified (headless Chrome, dev server)

- Keypad: wrong code `0000` → `ACCESS DENIED`; correct `0451` → hidden door open, `hiddenRoomFound:true`.
- Keycard B → Deep Level door `open:true, locked:false`.
- Camera sabotage → `CAM_01 broken:true`.
- Manual save → full page reload → CONTINUE: hidden and deep doors still open; `CAM_01` still broken; `keycardB` still owned; no console errors.
- Lifetime collect: add 2 fuel, remove 2, start Night 17 → objective `n17b` done (`collected.fuel=3`, current fuel 1) .
- Warden open-room chase: 2 hits took health 100 → 68; states reached `chase`; damage cooldown held.
- Endless: mode `endless`, 3 enemies, score HUD `SCORE 00000` visible.

### Build

- `npx tsc --noEmit` clean.
- `npm run build` succeeded: `dist/assets/index-J3Pdl0dI.js` 727 kB (193 kB gzip).
- Production preview smoke test passed: menu → Night 1 playing, `#score-label` hidden in story, no console errors.

### Notes

- No files were removed; no save version bump. Existing local saves remain loadable and are upgraded on the next save.
- The game remains a single-campaign-slot design. Challenge/endless state is intentionally not checkpointed.
- All test work was headless; no desktop windows were opened.

---

## Round 4 — advanced validation, world polish and final campaign pass (2026-12-03)

### Changed

1. **Real rigged Warden model** — replaced the blocky placeholder with a CC0 Grab3D werewolf (14.3 MB source). Optimized with gltf-transform to 695 KB (5% triangles, 512px WebP, meshopt) and embedded as base64 in `src/data/modelBank.ts`; `EnemyModel.ts` sets the meshopt decoder, clones the skinned rig, cross-fades walk/run, and tints the `stalker` variant darker. No `.glb` request is made at runtime.
2. **Doorway obstruction** — the vertical cable-conduit loop at x=2..44 crossed the Security doorway at x=20. Conduits now skip any corridor door gap (x=20/40). Verified visually.
3. **Balance / campaign softlock** — shelter sleep now recharges the flashlight battery, hunger and oxygen to 100 and restores 18 health. With only three batteries and one starting ration, the previous values made a 30-night run impossible without idling at the charger.
4. **Camera objectives** — Night 15 now requires two destroyed cameras and Night 25 three; `Narrative.autoComplete` checks the objective count instead of completing from a single earlier camera.
5. **Close-range awareness** — Warden notices a standing player within 3.4 m (2.0 m crouched) even when the patrol cone has turned away. This removes the “stood at 3 m and was ignored” failure while keeping the 17 m sight cone fair.
6. **Embedded concrete roughness** — the Poly Haven roughness JPEG was resized to 512px (23 KB) and embedded via `src/data/textureBank.ts`. Combined with the embedded Kenney audio bank, opening the game issues **zero** runtime `.ogg/.glb/.jpg` requests.
7. **Assets source separation** — development GLBs/audio/texture sources are kept in `assets-source/` and ignored by git; only the optimized embedded data ships in the repository.

### Verified (headless Chrome, production build)

- All 30 night definitions import and load; all objective targets resolve; story enemy count 0→6.
- Deterministic real-interaction chain Nights 1→14 with Wardens disabled (read, pickup, keycard doors, 0451 keypad, power, radio, cameras, sleep); Night 15 camera-count check.
- Night 17 fuel objective completes from two real pickups; lifetime counter survives consumption.
- Night 30 `decision` objective completes from the reactor interaction; elevator ending enters `state:ending`.
- Warden: 3 m LOS → chase → one telegraph/one attack in 3 s; behind-wall → search → return, no stuck search.
- Save/reload: `door:medical` open and `CAM_01` broken persisted across a full page reload.
- Production requests: no `.ogg`, `.glb`, `.jpg`, `.png` or `.webp` files; 20 audio samples decoded; both enemy model kinds present.
- Headless render sample: 75.3 FPS at 762×428, 175,664 triangles, 1,112 draw calls. Not an RTX 4060 result.

### Build

- `npx tsc --noEmit` clean.
- `npm run build` succeeded: `dist/assets/index-CBtJcpJO.js` 2,120.94 kB (1,009.02 kB gzip); CSS 26.96 kB.
- Production preview at `127.0.0.1:4173` boots to the menu and starts Night 4 with the Warden model.

### Not verified

Full 30-night human playthrough, real pointer lock, audio on speakers, mobile touch gestures, and RTX 4060 frame time remain open (B-011, B-012, B-013, B-014, B-015).
