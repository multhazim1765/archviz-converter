# 2D Input Requirements — Perfect 3D Conversion

## Best file (perfect conversion)
- **ASCII DXF** (AutoCAD: Save As → DXF), drawn in **model space, 1:1 scale**
- **Units set in the file** (`$INSUNITS`): feet / metres / mm — any is fine if set
- **One DXF per floor**, named in order: `01-ground.dxf`, `02-floor1.dxf`,
  `03-floor2.dxf`, `04-terrace.dxf`
- **Same origin (0,0) and same orientation on every floor** so floors stack exactly

## Layers (most important)
| Layer name | Contents |
|---|---|
| `WALL` (or `A-WALL`) | Walls only — centreline OR double-line closed rectangles |
| `DOOR` (or `A-DOOR`) | Door leaf line / opening line |
| `WINDOW` (or `A-GLAZ`, `A-OPEN`) | Window lines inside wall gaps |
| `STAIR` | Stair outline + direction (for stair core) |
| `COLUMN` | Column squares (big buildings) |
| `TEXT` | Room names, one text inside each room |
| `DIM`, `FURN`, `HATCH` | Dimensions/furniture/hatch — kept separate, ignored safely |

## Drawing rules
- Walls form **closed loops**; gaps only where a door/window sits
- No duplicate/overlapping wall lines; no broken micro-segments
- Lines/polylines only — explode blocks (door/window blocks → EXPLODE),
  no splines, no 3D solids, no xref left unresolved
- Room name text placed **inside** the room it names
- Title block, north arrow, notes outside the plan or on `TEXT`/`DIM` layers

## Extra info to give with the files (2D cannot carry these)
- Floor-to-floor height (default 10 ft + slab)
- Door height (default 7 ft), window height/sill (default 4 ft / 3 ft)
- Terrace: open terrace with parapet, or roof slab
- Facing direction, plot size/setbacks if exterior context is wanted
- Material preferences (flooring, wall colour) — defaults applied otherwise

## Files that will NOT convert perfectly (later phases)
- DWG binary (export DXF instead), scanned/image/PDF plans (no exact scale,
  needs ML perception + scale confirmation), plans with everything on one
  layer, furniture mixed into the WALL layer

## Minimum acceptable
A DXF with walls on any layer + correct units converts to a 3D shell.
Doors/windows/room names appear only if their layers/text exist.
