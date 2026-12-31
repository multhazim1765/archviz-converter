# Existing Projects Like ArchViz Converter (checked 2027-01-01)

Yes — similar products exist. None is an exact copy of our direction
(big buildings, multi-floor DXF, terrace, floor-wise view, minute details).

## Closest competitors
| Product | Input | What it does | Limit vs us |
|---|---|---|---|
| planto3D (.in) | DWG/DXF, PDF beta | Reads lines/layers/blocks → walls/doors/windows, IFC/OBJ/DXF export, multi-floor counts once, 10 credits/conversion, 30 free | No roofs, no structural/MEP; credit-based |
| BriqArc (Mumbai) | DXF/DWG/PDF/image/video | Walkable 3D, renders, IFC/DXF/GLB export, Vastu/NBC checks, ₹149 credit packs | New layouts one floor only, homes focus, credits |
| Planner 5D | Image/PDF/DWG/DXF | AI recognition → editable 2D/3D, furnishing | Premium for upload, home/interior focus |
| Sketch2Space | Sketch/PDF/DWG | AI reads walls/rooms/doors/windows/stairs, multi-floor + roof, DAE export | Paid plans for DWG |
| Archilogic | PDF/DWG/DXF | Enterprise space graph, IFC/GLB/API | $329/conversion, workplace portfolios |
| Cedreo | PDF/PNG/DWG/DXF underlay | Trace manually, 3D builds, renders | No AI recognition — manual tracing |
| Maket | Brief / PDF / image | Generates home plans, multi-floor paid | Generation, not exact conversion |

## Open research models
- CubiCasa5K multi-task model (GitHub) — floorplan image → walls/rooms/icons; CC BY-NC, research only.
- Raster-to-Vector / Raster2Seq / PlanFormer — image → vector walls/doors/windows; non-commercial.
- Neural Floorplan (SegFormer + graph) — raster → editable vector; research.
- FloorplanVLM (Qwen2.5-VL SFT on CubiCasa) — image → structured JSON; non-commercial.

## Our gap / differentiation
1. Big buildings first: G+ floors, stilt, terrace, stair/lift core, floor-wise separate view.
2. Exact DXF geometry (layers/blocks/units), minute details: steps, door leaves, mullions, columns, fixtures.
3. Indian apartment plans (2BHK/3BHK typical floors) as first-class test corpus.
4. Own product/self-hosted, no per-conversion credits for VMAKITEC clients.
5. Commercial-safe training data (synthetic paired generator), unlike NC research models.

Sources: planto3d.in/blog/floor-plan-to-3d-model, briqarc.com,
sketch2space.com/docs/best-floor-plan-sketch-to-3d-tools,
github.com/CubiCasa/CubiCasa5k (checked 2027-01-01; vendor claims).
