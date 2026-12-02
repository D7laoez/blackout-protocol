# Audio assets — attribution

All recordings in `public/assets/audio/kenney/` are **CC0 1.0 (public domain)** from Kenney (kenney.nl). Attribution is not required; it is included here as good provenance.

| Pack | Source | License |
|---|---|---|
| Impact Sounds | https://kenney.nl/assets/impact-sounds | CC0 1.0 |
| RPG Audio | https://kenney.nl/assets/rpg-audio | CC0 1.0 |

The files were retrieved from the CC0 mirror `GeorgeQLe/assets-sfx-combat` (GitHub) and are byte-identical to the Kenney packs. The original license texts are in `LICENSE-impact-sounds.txt` and `LICENSE-rpg-audio.txt`.

## Files used

- Footsteps: `footstep_concrete_1..3.ogg`, `footstep_tile_1..2.ogg`, `footstep_metal_1..2.ogg`, `footstep_generic_1..3.ogg`
- Doors: `door_open.ogg`, `door_close.ogg`, `door_creak.ogg`
- Interaction/UI: `metal_click.ogg`, `metal_latch.ogg`, `pickup.ogg`
- Combat/foley: `swing.ogg`, `hit.ogg`, `impact_heavy.ogg`, `glass.ogg`

The ambience and the remaining effects are still synthesized procedurally by `src/core/Audio.ts`; the game falls back to those if a sample fails to load.
