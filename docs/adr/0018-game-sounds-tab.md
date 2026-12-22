# ADR-0018: A Sounds tab like Scratch 3 in EduBlock Game

- Status: Accepted (owner's request, 2026-12-22)

## Context

The owner found EduBlock Game's Sounds tab empty: sprites started with no sound, the tab only listed sounds picked
from a small library of synthesized tones, and nothing could be recorded, uploaded or edited. In Scratch 3 every
sprite starts with a sound, and the Sounds tab shows each sound's wave with effects to change it.

## Decision

- Every new sprite, the stage and every example start with the built-in "Pop" sound. Saved projects keep the sounds
  they had; a sprite with none sees three buttons to add one.
- The tab works like the Costumes tab: tiles on the left (number, small wave, name, length, a copy and a delete
  button on the chosen one) and a round + button with Choose a sound, Record, Surprise and Upload a sound. The editor
  shows the wave, plays it with a moving line, renames it, and has undo and redo.
- Effects, as in Scratch 3: faster, slower, echo, robot, louder, softer, reverse, fade in, fade out and mute. Dragging
  across the wave chooses a part; effects then change only that part, and the part can be deleted or kept alone.
- Sounds are mono samples at 22 050 Hz (`game/src/assets/soundfx.ts`, without WebAudio, so it is unit-tested). A
  built-in sound is drawn into samples with an OfflineAudioContext when it is shown or edited; the first edit makes it
  the sprite's own copy, so the library sound and other sprites keep theirs.
- Recording uses the microphone through `getUserMedia` and `MediaRecorder` only while the recording dialog records;
  the quiet start and end are cut off. Uploads are read with `decodeAudioData`, so any format the browser reads works.
  Both, and every sound, stop at 10 seconds.
- The project's own sounds are 16-bit WAV files. In the project format (v2) they are assets of type `audio/wav`,
  saved only when a sprite or the stage uses them; in a project file they are `assets/<id>.wav`. Imported WAV data is
  checked like images (id, data URI pattern, at most 800 000 characters).
- A sound block names a sound by its id, its name or its number in the tab, like Scratch.
- The library has 37 synthesized built-in sounds with our own names. No Scratch sound, picture or logo is used.

## Consequences

- A recording or upload costs up to about 600 kB of the browser's storage. Saving warns when the storage is full,
  as it already does for pictures.
- Browsers that can't record (no `MediaRecorder`) or a microphone that is not allowed show a message, and the other
  ways to add a sound still work.
