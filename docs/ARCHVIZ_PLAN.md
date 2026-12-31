# ArchViz Plan — 2D Upload to Exact 3D Walkthrough

Status: planning. archviz.vmakitec.tech hosts demo projects (The Aurelia
Villa, The Solaris Residence) in an existing WebGL viewer with
Exterior/Dollhouse/Plan/Walk modes, floor selector, room list with
dimensions, sunlight control, and model/PNG export options. There is no
public 2D-upload flow yet. So the viewer largely exists — the missing
piece is the 2D parser producing a plan model this viewer can render.
Reuse the existing viewer; do not rebuild it from scratch. First, audit
how the demo models are defined in code (hardcoded data, JSON, or GLB?).

## Input format decides accuracy

| Format | Accuracy path |
| --- | --- |
| DXF/DWG (AutoCAD) | Best for "exact": real coordinates; layers can separate walls/doors/windows. |
| PDF (vector) | Workable: extract vector lines, but user must confirm scale. |
| JPG/PNG image | AI detection + mandatory user correction screen; no exactness guarantee in v1. |

TODO(Aham): pick the v1 format and provide one real sample file to build
against.

## Target data model: HouseConfig (already exists)

TASK-000 audit finding (Jarvis, from the repo, 2026-12-31): the viewer
renders a typed `HouseConfig` — `aurelia-villa/src/types/house.ts`,
validated by `src/schemas/houseSchema.ts`, example instance in
`src/config/aureliaConfig.ts`. It already contains levels, rooms
(zone/polygon, spawn point), walls (start/end/thickness/height),
openings (wallId, offset, width, height, sillHeight), slabs, stairs,
furniture, and materials — all dimensions in **feet**.

So no new plan model is needed: **parser output = HouseConfig JSON**.
Fields a 2D plan cannot provide (furniture, materials, spawn points,
room categories) get explicit defaults, flagged as assumed.

## Build phases

0. **Decisions** — v1 format + one real sample plan file. (Stack and
   target model verified: see above.)
1. **Parser prototype** — one sample file in, HouseConfig JSON out,
   verified by eye against the source dimensions.
2. **3D builder + viewer** — extrude walls, cut openings, floor/ceiling,
   first-person walkthrough (WASD + mouse, mobile touch).
3. **Correction step** — user confirms scale and fixes flagged
   walls/openings before generating the walkthrough.
4. **Polish** — materials, furniture, lighting, sharing/export.

Each phase is done only when Aham has seen it work on a real sample plan.
