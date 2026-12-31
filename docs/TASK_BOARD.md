# ArchViz Task Board

Jarvis + Aham write tasks here. Claude (VS Code) / Antigravity implement
one task at a time and update this file when done.

## Now

- [ ] TASK-001: Aham shares one real AutoCAD DXF plan file; validate the
      parser's layer conventions against it and fix what breaks.
- [ ] TASK-002: Room detection from closed wall loops (zones, areas).

## Next

- [ ] TASK-003: Correction editor on the 2D preview (move/delete walls
      and openings before generating).
- [ ] TASK-004: PDF (vector) input with scale confirmation.

## Blocked

- Real-world validation is blocked on TASK-001 (a real DXF sample).

## Done

- [x] TASK-000 (2026-12-31, Jarvis, repo read-only): Demo models are
      generated from typed `HouseConfig` (`aurelia-villa/src/types/house.ts`,
      feet; instance in `src/config/aureliaConfig.ts`, zod schema in
      `src/schemas/houseSchema.ts`), not loaded GLB. Stack: React 18 + TS +
      Vite + Three.js/R3F + zustand + Tailwind; Express/MySQL server.
      Parser target = HouseConfig. Solaris is an older plain-JS viewer.

- [x] TASK-005 (2026-12-31, Jarvis): Stage 1 prototype in this repo —
      ASCII DXF parser (LINE/LWPOLYLINE/POLYLINE/TEXT, $INSUNITS to feet),
      HouseConfig builder with opening attachment + warnings, Three.js
      viewer (Exterior/Dollhouse/Walk WASD + collision), sample plan,
      6 tests passing, production build verified. Preview shown to Aham.
- [x] TASK-006 (2026-12-31, Jarvis): Full check at Aham's request — unit
      tests expanded to 9 (LWPOLYLINE, no-WALL-layer fallback, stray
      opening skipped), Playwright e2e added (`npm run test:e2e`): real
      file upload of samples/sample-house-30x20.dxf -> 2D confirm
      (30.0x20.0 ft, 8 walls, 5 doors, 6 windows) -> Generate -> Exterior,
      Dollhouse, Walk+WASD screenshots visually inspected -> exported
      HouseConfig JSON verified (30x20, 11 openings). Bugs found & fixed:
      hidden panels showing due to CSS display override, door panels
      blocking walkthrough, dark interiors, tsconfig pulling in e2e specs.
      Still unvalidated: a real AutoCAD DXF (TASK-001).
