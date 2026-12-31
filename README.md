# ArchViz Converter — VMAKITEC

Upload a 2D floor plan, get an exact 3D walkthrough.

**Status: Stage 1 prototype.** DXF upload → 2D preview + scale confirmation
→ generated `HouseConfig` → Three.js walkthrough (Exterior / Dollhouse /
Walk with WASD). Built against an invented sample plan; a real client DXF
is still needed to validate layer conventions. The live ArchViz site and
the `Archviz3D` repo are untouched by this project.

## Run it

```bash
npm install
npm run dev      # local preview
npm test         # parser + builder tests
npm run build    # production build
```

## How it works

1. **Parse** (`src/dxf.ts`) — ASCII DXF entities (LINE, LWPOLYLINE,
   POLYLINE, TEXT) plus the `$INSUNITS` header. Walls come from `WALL`
   layers, openings from `DOOR` / `WINDOW` layers; coordinates are
   converted to feet explicitly, never guessed silently.
2. **Confirm** — 2D preview, plan size, warnings, and a scale-correction
   input before anything is generated.
3. **Build** (`src/house.ts`) — produces a `HouseConfig`, the same typed
   contract the existing ArchViz viewer renders (dimensions in feet).
   Ambiguous openings are flagged and skipped, not invented.
4. **Walk** (`src/viewer.ts`) — Three.js scene generated from the config:
   walls with real door/window cuts, floor/roof slabs, orbit + dollhouse +
   first-person walk with wall collision.

## Roadmap

- Validate against a real AutoCAD DXF; tune layer conventions.
- Room detection from closed wall loops (areas, categories, spawn points).
- Correction editor: move/delete walls and openings on the 2D preview.
- PDF (vector) input with scale confirmation; image input with AI
  detection + correction.
- Furniture/materials defaults, sharing, export (GLB/PNG).

Agents: read `AGENTS.md`, `docs/ARCHVIZ_PLAN.md`, `docs/TASK_BOARD.md`.
