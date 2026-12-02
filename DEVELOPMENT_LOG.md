# DEVELOPMENT LOG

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
