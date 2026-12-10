# ADR-0004: Vite + TypeScript, gradual migration from static scripts

- Status: Accepted (approved by the product owner 2026-12-09)
- Date: 2026-12-09

## Context
The code was three global JavaScript files without a build (±1,900 lines), with Blockly in `vendor/`.
Future plans (Supabase, hardware libraries from npm, many modules, a team/AI agents) need modules, types and bundling.

## Decision
- **Vite** as the build tool, **TypeScript `strict`**, Blockly & libraries from npm (remove the vendored Blockly after
  the migration; fonts stay self-hosted).
- The UI stays **framework-free** in Phase 0 (DOM + TS modules). Evaluate a light framework (Preact/Lit) in a new ADR
  when building the teacher dashboard in Phase 3, once the UI needs are clear.
- Migrate module by module: every step keeps the e2e tests green; no "big rewrite".

## Consequences
- A build step (`npm run build`) and static hosting for the build output are needed; opening `index.html` directly is
  no longer enough. For offline classes, the build can still be opened through the PWA or a local server.
- Types help AI agents and developers avoid mistakes between modules.
