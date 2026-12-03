# BUG TRACKER

Status values: **FIXED**, **OPEN**, **ACCEPTED** (intentional limitation), **VERIFY** (needs hardware/manual QA).

| ID | Severity | Area | Issue | Status | Evidence / note |
|---|---|---|---|---|---|
| B-001 | High | Interaction | `Map.values()` iterator consumed after first raycast, so no prompts | FIXED | Interactables snapshot in `Player.setInteractables`; doors now open |
| B-002 | High | Objectives | Pickups emitted `pickup`, objectives listened for `collect` | FIXED | `Level`/`Game` now dispatch `collect` |
| B-003 | Medium | Objectives | Radio choices did not complete radio objectives | FIXED | `Narrative.applyRadio` + `radio` event |
| B-004 | High | Cameras | Cameras mounted inside wall, LOS blocked by own wall | FIXED | Moved to z ±2.7; LOS skips collider containing ray origin |
| B-005 | High | Boot | Loading screen could hang in background tab (rAF throttling) | FIXED | Timers + immediate `boot.done` |
| B-006 | High | Save | Door/camera state reset on load | FIXED | `doorStates` / `camerasBroken`; verified after reload |
| B-007 | High | Campaign | “Collect N” could softlock if resource consumed before the night | FIXED | Lifetime `collected` counter; Night 17 fuel test passed |
| B-008 | Medium | Enemy AI | Chase attacks ignored walls within 1.35 m | FIXED | Attack now requires LOS; open-room chase still damages |
| B-009 | Low | Memory | Facility-memory cameras leaked geometry on reset | FIXED | Dispose geometries and unique lens material |
| B-010 | Low | UI | Endless/Challenge score was never rendered | FIXED | `#score-label` in HUD; hidden in story |
| B-011 | VERIFY | Input | Pointer lock cannot be validated in headless Chrome | OPEN | Needs one manual click on desktop Chrome/Edge/Firefox |
| B-012 | VERIFY | Audio | Procedural mix not auditioned on hardware | OPEN | AudioContext requires real gesture; check headphones/speakers |
| B-013 | VERIFY | Campaign | 30 nights validated structurally, not a full manual playthrough | OPEN | Play through late nights after balance changes |
| B-014 | VERIFY | Mobile | Touch layout/state tested, gestures not physically tested | OPEN | Test on an actual phone/tablet |
| B-015 | VERIFY | Performance | No frame-time benchmark on RTX 4060 | OPEN | Benchmark Low/High; GPU timing in Chrome |
| B-016 | ACCEPTED | CCTV | Camera feed freezes simulation while viewing | ACCEPTED | Interface design, not a live render target |
| B-017 | ACCEPTED | World | Six sectors reused across 30 nights | ACCEPTED | Deliberate scope; escalation via objectives/memory |
| B-018 | ACCEPTED | Combat | No firearms/melee | ACCEPTED | Stealth/evasion design; prompt allowed no weapons |
| B-019 | Low | Localisation | UI was English only | FIXED | English/Arabic interface with RTL and translated objectives; narrative prose remains English |
| B-020 | Low | QA | No instrumented “attack through a closed door” test | OPEN | Add a wall-placement AI test; LOS gate is in place |
| B-021 | Critical | Campaign | Night 30 `decision` objective never emitted | FIXED | `finalChoice` emits `decision`; `n30a.done=true` verified |
| B-022 | High | AI | No attack telegraph; damage felt unavoidable | FIXED | 0.5 s wind-up + pose/audio; damage after wind-up |
| B-023 | Medium | AI | Search could stare at an unreachable point | FIXED | 3.2 s per-point timeout, scan pauses |
| B-024 | Low | Audio | Missing OGG names returned Vite HTML and rejected decode | FIXED | Exact manifest; 20/20 decode, zero errors |
| B-025 | Low | UI | Language switch nested a second `#screen-menu` | FIXED | `outerHTML` replace, one node verified |
| B-026 | VERIFY | Localisation | Arabic story documents/radio/briefings not translated | OPEN | Interface/objectives are Arabic; prose remains English |
| B-027 | VERIFY | Assets | CC0 samples decoded but not auditioned on speakers | OPEN | Listen on hardware; gains may need tuning |

## Next bug-fixing order

1. B-011 / B-012 / B-014 / B-027 manual hardware checks.
2. B-026 complete Arabic narrative/document localisation.
3. B-020 automated LOS-through-door test.
4. B-013 full late-game balance and save migration replay.
5. B-015 performance benchmark, then tune High preset if needed.
| B-028 | High | World | A vertical cable conduit ran through the centre of the Security doorway | FIXED | Conduits skip corridor door gaps (x=20/40); screenshot verified clear opening |
| B-029 | High | Campaign | Sleep did not restore battery/hunger; 30 nights became an unavoidable resource death | FIXED | Shelter sleep restores battery/hunger/oxygen to 100, +18 health |
| B-030 | Medium | Campaign | Night 15/25 camera objectives auto-completed from cameras destroyed on earlier nights | FIXED | `n15a` requires 2, `n25b` requires 3 destroyed cameras; `autoComplete` honours objective count |
| B-031 | VERIFY | Campaign | No full human 30-night playthrough after balance changes | OPEN | B-013 covers it; structural audit and Nights 1→3 passed |
| B-032 | VERIFY | Assets | Warden model is an optimized CC0 werewolf (low-poly/stylized), not photoreal AAA | OPEN | Accepted art-direction trade-off; embedded meshopt model is ~695 KB |
| B-033 | VERIFY | Performance | Headless 75 FPS sample is not RTX 4060 evidence | OPEN | Pending B-015 |
