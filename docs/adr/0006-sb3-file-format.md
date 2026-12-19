# ADR-0006: Projects are saved as Scratch `.sb3` files

- Status: Superseded by [ADR-0007](0007-board-first.md) (2026-12-19)
- Date: 2026-12-10
- Supersedes: the "`.sb3` compatibility: no, except partial import" line of ADR-0001 and the `.kbk` file of
  ARCHITECTURE §7. The rest of ADR-0001 (our own engine on Blockly, no Scratch code or assets) still holds.

## Context
Teachers move between EduBlock, Scratch and PictoBlox. The product owner wants EduBlock's save file to be the same
format as Scratch: a `.sb3` file that Scratch opens. EduBlock also has blocks Scratch doesn't have (AI, extensions,
boards), so a plain `.sb3` would lose them on every save.

The `.sb3` format is a ZIP with `project.json` (targets, blocks, costumes, sounds) and the asset files, named
`<md5>.<ext>`. Scratch reads `project.json` and the assets it names, and ignores other files in the ZIP. We write the
format ourselves from its public description; no Scratch code (AGPL-3.0) is used.

## Options considered
| | A. Keep `.kbk`, add export/import | B. Only `.sb3`, Scratch data only | C. `.sb3` + EduBlock data inside |
| --- | --- | --- | --- |
| Scratch opens the file | Only exported copies | Yes | Yes |
| EduBlock-only blocks kept | Yes | No, lost on save | Yes |
| One file for teachers | No (two kinds) | Yes | Yes |

## Decision
Choose **C**. *File → Save to your computer* writes `<name>.sb3`:
- `project.json`: a valid Scratch 3 project (stage, sprites, costumes, backdrops, sounds, positions; code translated
  to Scratch blocks where Scratch has the same block).
- The assets: built-in sprites as SVG (80×80, as on our stage), painted/uploaded pictures as PNG (sprites 160×160 at
  `bitmapResolution` 2, backdrops 480×360), sounds as 16-bit mono WAV.
- `edublock.json`: the whole EduBlock project (format v2, ARCHITECTURE §7) with pictures pointing at the PNG files
  above. When EduBlock opens a `.sb3` that has it, nothing is lost.

A `.sb3` without `edublock.json` (made in Scratch) is imported partially (PRD A7, ROADMAP 0C.8). Old `.kbk` files
still open. `localStorage` keeps format v2 JSON (it is not a file).

## Consequences
- One file type for teachers; Scratch opens EduBlock projects.
- If a project is changed in Scratch and saved there, `edublock.json` is dropped; EduBlock then reads the Scratch part
  only, and EduBlock-only blocks are gone from that copy.
- Every new block needs a Scratch mapping (or is marked "EduBlock only") — added to the "new blocks" rule in
  AGENTS.md §3.
- Files are bigger than `.kbk` (each costume also stored for Scratch).
