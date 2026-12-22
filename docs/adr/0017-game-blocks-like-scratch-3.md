# ADR-0017: EduBlock Game blocks follow Scratch 3

- Status: Accepted (owner's request, 2026-12-22)

## Context

Students and teachers come to EduBlock Game from Scratch 3. The owner found blocks that were missing ("touching
color" in Sensing), named differently ("pick integer" instead of "pick random") or in another order, and asked that
the block names and their order in every category be the same as in Scratch 3.

## Decision

- The core categories (Motion, Looks, Sound, Events, Control, Sensing, Operators, Variables, My Blocks) have the same
  blocks, in the same order, with the same inputs and default values as Scratch 3, for sprites and for the stage.
  Pen, Music and Text to Speech follow their Scratch 3 extensions as far as the engine supports them (four drums and
  four instruments).
- Block text follows Scratch 3's English wording (scratch-blocks, Apache-2.0) and, in Indonesian, the wording students
  see in Scratch 3's Indonesian editor. These are short labels, written into our own dictionary
  (`game/src/i18n/id.ts`); no Scratch code, picture or logo is used, and "Scratch" is still not a feature name.
- Blocks Scratch 3 has that EduBlock Game lacked were added and work on the stage: touching color and color is
  touching color (pixel-based, other sprites included), touching mouse-pointer/edge/sprite by the sprites' pictures,
  switch backdrop and wait, next/previous/random backdrop, all seven graphic effects, sound pitch and pan, change
  volume, when loudness/timer > n, set drag mode, loudness (microphone, measured on the device and never recorded),
  days since 2000, username (empty: there are no accounts), pick random, mod, round, asin/acos/atan, the list
  reporter, and the pen colour/saturation/brightness/transparency blocks.
- Older blocks that do the same as a new one (`controls_repeat_ext`, `controls_if`, `math_random_int`, …; listed in
  `SAME_AS` in `game/src/blocks/catalog.ts`) stay registered so saved projects open and run, but the palette only
  offers the new ones, and a mission asking for one is met by the other.

## Consequences

- Volume and sound effects belong to each sprite (and the stage), as in Scratch 3. Tempo starts at 60 and pen size at
  1, the Scratch 3 defaults.
- The palette's Indonesian names change (for example "Kejadian", "Sensor", "Balok Saya"), so the tour and missions
  were updated to match.
