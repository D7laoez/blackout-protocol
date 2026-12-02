# BLACKOUT PROTOCOL — QA REPORT

**Build:** Vite 7.3.8 / Three.js 0.187 / TypeScript 5.9
**Environment:** Windows 10, Node 25.7, npm 11.10, Chrome headless (Browser Use), software WebGL, viewport 762×428
**Date:** 2026-12-02

The tests below were run against the running game (dev server `127.0.0.1:5173`) and the production build (`127.0.0.1:4173`). Results are based on actual tool output and DOM/game-state inspection, not code inspection alone.

## Test matrix

| # | Test | Expected | Actual | Status |
|---|---|---|---|---|
| 1 | Boot & loading screen | Loads to main menu, no console errors | Menu loaded, `window.__bp.state() === 'menu'`, `__errs` empty | PASS |
| 2 | Main menu | CONTINUE disabled with no save; all modes visible | CONTINUE disabled, save info "NO LOCAL DATA" | PASS |
| 3 | New campaign | Spawn in shelter, HUD visible, Night 1 objectives | Player at (-14.5, 1.2), sector shelter, 3 objectives, HUD visible | PASS |
| 4 | WASD + collision | Movement and wall/door collision | Player x −14.5 → −6.54, stopped by closed shelter door collider | PASS |
| 5 | Door prompt/interaction | Prompt appears; E opens door | "Open SHELTER door" prompt; door `open:true` after E | PASS |
| 6 | Documents | Note opens reader, objective completes | DOC_01 reader shown, n1a done | PASS |
| 7 | Item pickup | Battery added, collect objective completes | Battery count 1, n1b done (after event-type fix) | PASS |
| 8 | Save terminal / checkpoint | Save written, objective n1c completes, IndexedDB record | n1c done; save available after page reload with correct night | PASS |
| 9 | Sleep / night advance | Report modal, Night 2, new objectives | Report "NIGHT 02 — COLD START", night 2, 3 new objectives | PASS |
| 10 | Power routing | Route sector, fuel deducted, lights/cameras powered | corridor powered, fuel 42 → 36, lights updated | PASS |
| 11 | Radio / trust | Choice changes trust, radio objective completes | Trust 1 after cooperative answer, n2c done | PASS |
| 12 | Inventory / documents / map | Panels render, map draws | Inventory cards, document reader, map canvas non-empty (576,000 painted pixels) | PASS |
| 13 | Security terminal / CCTV | Terminal lists cameras, feed opens and exits | 6 cameras listed; state `camera`, overlay shown; exit restores play | PASS |
| 14 | Camera detection | Powered camera raises alarm | CAM_01 watch 3.0 s, alarm 7.1 s, memory alarms 1 (after LOS fix) | PASS |
| 15 | Camera sabotage | Camera breaks, alarm and memory increment | CAM_01 broken, camerasDestroyed 1, alert toast + alarm | PASS |
| 16 | Facility memory — surveillance | Corridor heat spawns a new camera | `seg1` heat 21 → `camerasSpawned:["seg1"]`, `CAM_X1` added | PASS |
| 17 | Warden AI states | Patrol → suspicion → chase → attack | patrol → chase (suspicion 3.7) → attack → investigate; player HP 100 → 49 in first test | PASS (states) |
| 18 | Damage balance | Individual hits should not burst-kill | Open-room chase: two hits took HP 100 → 68 in 5 s (≈16 per hit); invulnerability + 2.2 s cooldown held | PASS |
| 19 | Keycard door | Level B card unlocks Deep Level | `keycardB` added → `door:deep` became `open:true, locked:false` | PASS |
| 20 | Keypad / hidden room | Wrong code denied; 0451 unlocks | Keypad opened; `0000` → `ACCESS DENIED`, `0451` → door open, `hiddenRoomFound:true` | PASS |
| 21 | 30-night progression | Nights 1→30 with correct objectives | Automated forced-completion run reached Night 30; objective set `n30a` correct | PASS (structure) |
| 22 | Ending gates | Containment needs trust; Ascent needs C+deep; Truth needs C+deep+evidence+hidden | No-trust reactor denied; after trust/C/deep/docs all three available; containment and truth endings triggered | PASS |
| 23 | Challenge success | Cold Start completes, score, best saved | "SCENARIO COMPLETE", score 1954, best 1956, `state:paused` | PASS |
| 24 | Challenge failure | Ghost Wing alarm fails run | `SCENARIO FAILED`, `runEnded:true` | PASS |
| 25 | Endless mode | Wave clear → next wave, enemies increase, score | Wave 1 report, Wave 2, 4 enemies, score 250 | PASS |
| 26 | Save across reload | Continue restores night/inventory/objectives | Night 2 restored with keycard A + 3 medkits after full page reload | PASS |
| 27 | Settings quality | Low reduces lights/pixels; High restores | Low: 22/31 lights, pixel ratio 0.6; High: 31 lights | PASS |
| 28 | Touch UI | 8 touch buttons, touch mode toggles | `.touch-ui.enabled`, 8 buttons, input touch true/false | PASS (layout) |
| 29 | Production build | `npm run build`, preview boots, game starts | Build success; prod menu and Night 2 spawn, no errors | PASS |
| 30 | Pointer lock | Click captures mouse | Not testable reliably in headless — tab is reset by the harness on pointer-lock acquire | NOT TESTED |
| 31 | Audio | Web Audio ambient/effects | Audio init on first gesture, no runtime errors observed; no listening verification in headless | PARTIAL |
| 32 | Performance | Stable 60 FPS target | Headless software renderer is not representative; visual scenes 762×428 rendered. No frame-time benchmark on RTX hardware | NOT TESTED |
| 33 | Door persistence | Open/unlocked doors survive save + reload | `door:hidden` and `door:deep` both restored `open:true, locked:false` after full reload → CONTINUE | PASS |
| 34 | Camera persistence | Sabotaged camera stays broken after reload | `CAM_01 broken:true` before save and after reload | PASS |
| 35 | Collect softlock | “Collect 2 fuel” completes even after fuel is consumed | Added 2 fuel, removed 2, Night 17 objective `n17b` auto-completed from lifetime count (`collected.fuel=3`) | PASS |
| 36 | Endless score HUD | Score appears only outside story mode | Endless: `#score-label` = `SCORE 00000`, display `block`; story hides it | PASS |

## Bugs found during testing and fixed

1. **Interaction prompts missing** — `Map.values()` iterator was consumed after the first raycast. Fixed by snapshotting interactables in `Player.setInteractables`.
2. **Pickups did not complete objectives** — collect objectives listened for `pickup` instead of `collect`. Fixed in Level and Game.
3. **Radio objectives never completed** — `Narrative.applyRadio` mutated trust but did not emit the objective event. Game now dispatches `radio`.
4. **Challenge result overwritten** — power panel refresh replaced the result modal. Guard added when `runEnded`.
5. **Cameras blind behind walls** — corridor cameras were mounted inside the wall and line-of-sight started inside a collider. Cameras moved inward; LOS now ignores an origin-containing collider.
6. **Shared lens material** — breaking one camera darkened every prop using `mats.black`. Lens material is now per-camera and restores on reset.
7. **Boot hang in background tabs** — loading used `requestAnimationFrame`, which can be throttled. Replaced with timers and immediate boot dismissal.
8. **Startup / mode-switch freeze** — the entire level was rebuilt on every mode start. Added `Level.resetForRun()`; mode switch measured ~48 ms afterwards instead of several seconds.
9. **Burst deaths** — two Wardens could kill from full health in ~4 seconds. Added hit invulnerability and reduced per-hit damage.
10. **Mobile sprint/crouch stuck** — touch buttons remained pressed after release. Fixed pointerup state.
11. **Map spoiler** — the hidden observation room was drawn before discovery. Hidden sector now filtered from the map.
12. **Dead/ending modal close could resume a finished run** — `closeTopModal` now returns to menu when `runEnded`.
13. **Save objective** — manual save now marks the shelter terminal objective.
14. **World state not saved** — doors and sabotaged cameras reset on every load. Saves now carry `doorStates` and `camerasBroken`; verified across a full page reload.
15. **Collect-objective softlock** — a “collect N” night objective checked current inventory, so using the fuel/medkit before that night made it impossible to complete. Inventory now tracks lifetime pickups and objectives use that counter.
16. **Wardens attacked through thin walls** — chase attacks ignored geometry within 1.35 m. Attacks now require line of sight through the collider set.
17. **Extra-camera geometry leak** — facility-memory cameras added across runs were removed from the scene without disposing geometry/lens material; reset now disposes them.
18. **Hidden score in arcade modes** — Endless/Challenge score was in HUD state but never rendered. Added a dedicated HUD score line, visible only outside story mode.

## Remaining issues / known limitations

- **Pointer lock** cannot be verified in the headless harness; desktop users must click the view once. Recommend manual verification in Chrome/Edge/Firefox.
- **Audio mix** is procedural and was not auditioned on hardware speakers/headphones during this QA pass. The AudioContext stays uninitialised until a real user gesture, so headless `audio().state` reports `none`.
- **Damage balance** was re-measured in open space (100 → 68 after two hits). The new line-of-sight gate on attacks was verified for normal open-room pursuit; a separate instrumented “attack through a closed door” test was not run because it needs a precise wall placement.
- **30 nights** was validated structurally by forcing objectives and advancing; it was not played as 30 full manual sessions.
- **Mobile touch gestures** were tested at layout/state level only.
- **Performance** on the target RTX 4060 was not benchmarked; only software-rendered headless run was possible.
- **Save** does not persist individual door open/locked states or individual broken cameras across reloads; facility memory counts and discovered rooms do persist. Doors reset.
- **Visuals**: procedural textures are 256 px, dynamic light count is high on High; the look is stylized industrial, not photoreal AAA. Low/Medium presets reduce lights and resolution.
- **No combat weapons** by design. Stealth/evasion only.
- **CCTV feed** freezes the simulation while viewing.
- **English UI only**; no localization.

## Manual verification checklist (recommended)

1. Open `npm run dev`, start a New Game.
2. Click the canvas → confirm pointer lock and mouse look.
3. Walk to the door, use E, read DOC_01, collect battery, save, sleep.
4. Pause → Settings → Low/High → confirm frame-rate and shadows change.
5. Terminal in Security → camera feed → switch 1–6, Esc.
6. Hidden door: use STORAGE door, type 0451, confirm open.
7. Deep Level door with keycard B.
8. Let a Warden see you and confirm 5–6 hits are survivable with healing.
9. Finish a Challenge and reload the page; confirm best score.
10. Rebuild and serve `dist` on a static host.

## Deliverable checklist

- [x] Playable 3D browser game, not a static site
- [x] Main menu + Continue/New/Endless/Challenges/Settings/Credits
- [x] First-person controller, collision, interactions
- [x] Six connected sectors + maintenance tunnel + hidden observation room
- [x] Power grid, doors, terminals, containers, keycards, documents, tapes, cameras, elevator, reactor, core
- [x] Stealth AI with patrol/hearing/sight/investigation/search/pursuit/return
- [x] Facility-memory consequences (cameras, speed, shelter sweeps, trust)
- [x] 30-night campaign data and three gated endings
- [x] Endless Survival (5 waves) and 3 scored Challenges
- [x] IndexedDB save + autosave + validation + fallback
- [x] Procedural audio and graphics
- [x] Responsive HUD/panels + touch controls
- [x] Graphics presets, resolution scale, shadows, FOV, subtitles
- [x] Production build and deployment instructions
- [x] QA report and known limitations
