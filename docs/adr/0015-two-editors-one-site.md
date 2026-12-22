# ADR-0015: Two editors on one site, with a landing page

- Status: Accepted (owner's request, 2026-12-22)
- Partly reverses: ADR-0007 (the stage and sprites come back, in their own editor)

## Context

On 2026-12-19 the stage and sprites were removed so EduBlock could focus on boards (ADR-0007). On 2026-12-22 the
owner asked to bring the Scratch-style editor back, because their organisation still needs a stage-and-sprites tool,
on its own page, with a landing page that leads to both.

## Options considered

1. Put the stage and sprites back inside the board editor. Mixes two products in one screen and one project format.
2. A second repository and site. Two deploys, two service workers, and students' work split across two addresses.
3. One repository and one site with three pages: a landing page at the root, the board editor at `hardware/` and the
   stage editor at `game/`.

## Decision

Option 3. The archived v0.2.0 editor (branch `arsip/scratch-v0.2.0`) lives in `game/` (its own `src/`, tests and
missions) and is called **EduBlock Game**; the board editor is **EduBlock Hardware**. One Vite build makes the three
pages; one service worker at the site root caches all of them (`public/sw-register.js`).

- Storage stays apart: EduBlock Game saves under `kbg-*` keys; the board editor keeps `kb3-*`/`kb4-*`. EduBlock Game
  only *reads* the old stage project (the copy the board editor kept in `kb3-project-scratch-backup`, or `kb3-project`
  when it is still a stage project), so a student's work from before 2026-12-19 opens again and nothing of the board
  editor is changed. Language, theme and block size are shared on purpose.
- The rule-based "AI Text" extension stays removed (owner, 2026-12-19); its two examples and its mission went with it.
- "Scratch" is not used as a feature name (AGENTS.md: third-party names only to state compatibility).

## Consequences

- The board editor moved from the site root to `hardware/`. Links to the root now open the landing page; saved work
  is per site, not per page, so nothing is lost.
- Tests: `tests/` covers the board editor, `game/tests/` EduBlock Game and `landing/` the landing page. Playwright
  projects pick the page with `baseURL`, so tests keep calling `page.goto('./')`.
