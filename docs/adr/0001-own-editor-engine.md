# ADR-0001: Our own editor engine on top of Blockly, not a Scratch fork

- Status: Accepted (approved by the product owner 2026-12-09)
- Date: 2026-12-09

## Context
KodeBlok should feel familiar to Scratch/PictoBlox students and support many boards. There are two paths:
continue our own engine (Blockly 13 + our own stage runtime, already working) or fork the Scratch 3 editor as some
other products do.

Facts checked on npm on 2026-12-09: `scratch-gui`, `@scratch/scratch-gui` and `scratch-vm` are licensed
**AGPL-3.0-only**.

## Options considered

| | A. Own engine (Blockly) | B. Fork the Scratch 3 editor |
| --- | --- | --- |
| License | Free to choose (Blockly is Apache-2.0) | AGPL-3.0: all site code (including changes) must be opened to users |
| `.sb3` compatibility | No, except partial import (P2) | Full |
| Initial features | Fewer, must be built | Very complete |
| Code size & complexity | Small, fully understood | Very large, many legacy layers |
| Identity & brand | Free | Looks like Scratch; Scratch branding and assets must be replaced |
| Hardware & class integration | Designed from the start | Must adapt to Scratch's extension architecture |

## Decision
Choose **A**: continue our own engine on top of Blockly. Don't copy Scratch/PictoBlox code, assets (images, sounds,
costumes) or distinctive look. The need to use old Scratch projects is met by partial `.sb3` import (PRD A7).

## Consequences
- Full control over license, brand, performance and class/hardware integration.
- Standard Scratch features (procedures, clones, paint editor, etc.) must be built ourselves → on the roadmap.
- Students can't open Scratch projects in full.
- If the product owner chose B, this ADR would be rejected and Phase 0 of the roadmap rewritten.
