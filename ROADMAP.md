# ROADMAP

## Now (Round 4 pass)

- [x] Persist door/camera state in campaign saves with backward-compatible schema.
- [x] Fix “collect N” softlocks via lifetime pickup counters.
- [x] Require line of sight for Warden melee attacks.
- [x] Show Endless/Challenge score in the HUD.
- [x] Dispose facility-memory camera resources on reset.
- [x] Warden attack wind-up, patrol reversal, point search, close awareness, wall sliding.
- [x] CC0 Kenney audio bank + Poly Haven roughness map.
- [x] Arabic/English interface with RTL and translated objectives.
- [x] Fix Night 30 decision objective.
- [x] Production build after this pass (`npm run build`).
- [x] Push the update to `D7laoez/blackout-protocol` (Round 4).

## Next (stability, no new architecture)

- [x] Real rigged CC0 Warden model embedded (no runtime GLB fetch).
- [x] Remove the cable conduit from the Security doorway.
- [x] Restore battery/hunger on sleep so the 30-night resource curve is survivable.
- [x] Require distinct cameras for Night 15/25 objectives.

- [ ] Manual pointer-lock, audio and mobile gesture pass on real hardware.
- [ ] Full 30-night human playthrough with resource accounting; structural audit + real Nights 1→3 passed.
- [ ] Automated AI test for attack-through-door and detection around corners.
- [ ] Add a save-schema migration test (old v1 shape without optional fields).
- [ ] Benchmark Low/Medium/High on the RTX 4060; record average frame time and GPU memory.
- [ ] Add explicit “Return to menu” confirmation when a run is active; avoid accidental loss.
- [ ] Surface save timestamp and night in the Continue button more clearly.

## Later (content and depth)

- [ ] More sector-specific set dressing and audio cues without changing level layout.
- [ ] Additional documents/recordings that react to facility memory.
- [ ] Optional accessibility: larger subtitles, reduced head bob, colour-blind-safe status lights.
- [ ] GitHub Pages deployment of `dist/` for a one-click browser build.
- [ ] CI: type-check + build on push; optional Playwright smoke tests.

## Explicitly out of scope

- Rewriting the engine or replacing Three.js.
- Adding firearms/combat progression.
- Downgrading the existing visual identity.
- Large asset packs or paid dependencies.
