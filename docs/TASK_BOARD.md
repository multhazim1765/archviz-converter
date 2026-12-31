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
- [x] TASK-007 (2026-12-31, Jarvis): Validated against free real-world DXF
      files (cadkit apartment plan MIT/Apache-2.0; Render a House 1-bed and
      2-bed concepts, mm). Sizes exact from $INSUNITS. Parser upgraded:
      double-line wall rectangles collapse to centrelines, A-OPEN/GLAZ
      layers read as windows, openings attach across wall gaps, door-leaf
      lines attach by hinge, duplicate symbol lines deduped, dimension/grid
      text filtered from room labels. Result: cadkit 30 walls/19 openings/
      7 rooms, dollhouse screenshot visually verified; 10 unit + 2 e2e pass.
- [x] TASK-008 (2026-12-31, Jarvis): Aham asked for a proper 2D->3D model
      trained/sourced from real 2D + their 3D, applicable to big buildings
      (floors, terrace). Researched paired datasets (FloorPlanCAD,
      CubiCasa5K, Structured3D, Kaggle 503, Innerscene CC0) — see
      docs/MODEL_PLAN.md; big annotated sets are non-commercial, so plan =
      ML perception + deterministic geometry + synthetic paired generator.
      Implemented multi-floor stacking (one DXF per floor) + terrace
      parapet + sample building; 11 unit + e2e pass, screenshot verified.
      Next: stair cores, room detection, synthetic generator.
- [x] TASK-009 (2027-01-01, Jarvis): Aham asked for clear joints, suitable
      materials, and floor-wise separate view. Added procedural materials
      (tile floor, plaster walls, concrete slab), slab fascia joint bands,
      corner trims, window sills, and a floor selector (All floors / GF /
      Floor 1 / Floor 2 / Terrace) — selecting a floor shows only that
      floor in dollhouse view. Screenshots verified; tests pass.
- [x] TASK-010 (2027-01-01, Jarvis): Downloaded free CC0 G+6 apartment DXF
      set from Innerscene (ground stilt, typical floor, terrace). Files
      insert the plan as a BLOCK, so parser gained BLOCK/INSERT expansion
      (transform, inherited layer), A-WALL-PATT exclusion, and sheet-label
      filtering. Verified: 78.7 x 52.5 ft exact, typical floor 364 walls /
      26 doors / 57 windows / 30 room labels; stacked building screenshot
      + floor-wise view verified.
- [x] TASK-011 (2027-01-01, Jarvis): Aham: steps not visible; fix all
      minute matters diagram->3D. Parser now keeps detail segments;
      stair tread clusters detected and built as 3D steps with nosing,
      fixtures/railings/columns extruded, door leaves shown open, window
      mullions + sills. Dollhouse mode clips walls at half height so
      stairs/rooms inside are visible. Verified on G+6 (8 steps/floor).
- [x] TASK-012 (2027-01-01, Jarvis): planto3D parity features Aham asked
      for: roof types (flat/terrace/pitched — planto3D has no roof),
      exports OBJ + GLB + layered DXF + JSON, DWG upload accepted with
      clear conversion guidance (direct DWG via ACadSharp later),
      multi-floor already one conversion. Screenshot verified.
- [x] TASK-013 (2027-01-01, Jarvis): material themes (9: premium marble/
      teak, luxury dark, modern concrete, classic cream, terracotta,
      coastal white, sandstone, clay/without-material) with live switch
      preview; furniture + garden/trees from 2D layers with toggles;
      DXF meta tags MATERIAL:/WALL HEIGHT:/ROOF:/COLOUR: auto-update UI
      (terrace floor also auto-selects terrace roof); perfect-requirement
      sample DXF (material+height+roof+furniture+garden+stairs+columns)
      verified end-to-end with screenshots incl. clay switch.
- [x] TASK-014 (2027-01-01, Jarvis): Aham uploaded 3BHK first floor and
      output was wrong: full-rectangle slab over L-shaped plan/open
      terrace + chunky per-line furniture. Fixed: footprint-tiled slabs
      (exterior-wall parity), furniture grouped into pieces (277 lines
      -> 54 pieces), corner trims only at real corners. Verified with
      his exact file, screenshots.
- [x] TASK-015 (2027-01-01, Jarvis): villa sheet file (plan+elevations+
      sections side by side, 244 ft wide) converted wrong. Added sheet
      splitting: cluster walls, pick floor-plan cluster by labels/
      furniture/openings, ignore elevations. Pool layer -> blue water.
      Verified: plan 59.1x48.4 ft selected from 5 drawings.
