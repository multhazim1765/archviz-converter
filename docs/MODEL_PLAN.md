# ArchViz 2D→3D Model Plan (2026-12-31)

Goal (Aham): conversion must work properly, not only on the sample —
including big buildings: multiple floors, terrace, etc. Source real 2D
plans and their 3D counterparts to train/improve the model.

## The right architecture (not "train a model to output 3D")

Exact geometry must never come from a generative model. The system is:

1. **Perception** — understand the 2D drawing: walls, doors, windows,
   rooms, stairs, labels, scale. Rules first (DXF layers/entities are
   already structured); ML only where rules fail (raster PDF/image plans,
   messy layers, symbol spotting).
2. **Geometry builder** — deterministic: perception output → HouseConfig
   (levels, walls, openings, slabs, parapet) → Three.js walkthrough.
   Multi-floor stacking + terrace parapet landed 2026-12-31
   (`buildBuildingConfig`, one DXF per floor).
3. **Correction screen** — user confirms scale/floors/openings before 3D.

ML is trained to *read* drawings (segmentation / symbol detection), never
to invent the building. That keeps dimensions exact and auditable.

## Paired 2D↔3D / annotated sources found

| Source | What it gives | Size | Licence | Use for us |
|---|---|---|---|---|
| FloorPlanCAD | Real CAD floor plans (SVG+PNG), every line tagged, 35 classes (doors, windows, walls…) | 15,663 | CC BY-NC 4.0 annotations; drawings not owned by authors | Research/benchmark only — **not commercial training** |
| CubiCasa5K | Floor-plan images + SVG polygons: walls, doors, windows, rooms, ~80 categories | 5,000 | CC BY-NC 4.0 | Research only — **not commercial training** |
| Structured3D | House designs with 3D structure annotations + floorplans + renderings | 3,500 houses / 21,835 rooms | Terms-of-use agreement form | Research; needs agreement |
| Kaggle 503 house plans | DXF + JSON (rooms/walls/doors/windows in metres) + CSV per plan | 503 | Site terms (check) | Paired 2D↔structured data; verify licence before commercial use |
| Innerscene library | Public-domain/CC0 DXF: house sets, G+6 apartment, barndominium | 1,351 DXF | CC0 | **Commercial-safe test corpus** |
| cadkit samples | Apartment plan DXF | few | MIT OR Apache-2.0 | Commercial-safe tests |
| Render a House templates | 1/2-bed house DXF (mm) | 3 | Free personal/commercial, no redistribution | Testing only |

Links: huggingface.co/datasets/Voxel51/FloorPlanCAD ·
github.com/CubiCasa/CubiCasa5k · structured3d-dataset.org ·
kaggle.com/datasets/aiarchitectures/house-plans-dxf-json-csv ·
innerscene.com/tools/library/drawings/format/dxf · cadkit.org/demo/samples

## Commercial-safe training data strategy

The big annotated datasets are non-commercial, so a VMAKITEC product
cannot train on them. Instead:

1. **Synthetic paired generator (ours)** — procedurally generate floor
   plans (rooms, walls, doors, windows, stairs, multiple floors, terrace)
   and emit both the DXF (varied layer conventions: A-WALL, WALLS,
   double-line, mm/feet/metres, symbol styles) and the exact HouseConfig
   ground truth. Unlimited, licence-clean, matches Indian plan styles if
   we encode them.
2. **Real DXF corpus for validation** — CC0/MIT files (Innerscene, cadkit)
   + Aham's own client plans (with permission) as a held-out test set:
   measure wall/opening/room detection accuracy per file, fix rules.
3. **ML perception model** — train segmentation/symbol detection on the
   synthetic pairs (rendered raster + vector), evaluate on the real
   corpus. Only needed for PDF/image input and messy DXF; clean DXF stays
   rule-based and exact.

## Roadmap

- [x] Single floor DXF → 3D (Stage 1), real-file fixes (double-line
      walls, A-OPEN, gap openings, door-leaf hinge)
- [x] Multi-floor stacking (one DXF per floor) + terrace parapet
- [ ] Stair/lift core detection + slab cutouts between floors
- [ ] Room detection from closed wall loops (real room polygons/areas)
- [ ] Correction editor on 2D preview (fix walls/openings before 3D)
- [ ] Synthetic paired-data generator (DXF + HouseConfig ground truth)
- [ ] PDF vector input; then raster image input with ML perception
- [ ] Evaluation harness: accuracy report over the real DXF corpus
