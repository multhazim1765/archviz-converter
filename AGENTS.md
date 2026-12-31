# ArchViz — Agent Instructions

This file is the shared source of truth for every coding agent working on
ArchViz (Claude in VS Code, Antigravity IDE) and for Jarvis, who plans,
writes task prompts, and reviews the work with Aham.

Read `docs/ARCHVIZ_PLAN.md` and `docs/TASK_BOARD.md` before starting a task.

## Project goal

A user uploads a 2D floor-plan file and gets an **exact 3D walkthrough**
converted from it — same wall positions, room sizes, and door/window
openings as the source plan.

This repo is `multhazim1765/archviz-converter`, created 2026-12-31 so the
live `Archviz3D` repo stays undisturbed — never write to `Archviz3D`.
Stage 1 prototype exists here: DXF upload -> 2D preview/scale confirm ->
HouseConfig -> Three.js walkthrough, built against an invented sample
plan (`samples/sample-house-30x20.dxf`). It is not live and not yet
validated against a real client DXF. Do not describe it as finished.

Verified from repo `multhazim1765/Archviz3D` (2026-12-31): the Aurelia app
(`aurelia-villa/`) is React 18 + TypeScript + Vite + Three.js
(react-three-fiber/drei) + zustand + zod + Tailwind, with an Express/MySQL
server. Demo models are NOT loaded GLB files: they are generated from a
typed config — `HouseConfig` in `aurelia-villa/src/types/house.ts`
(levels, rooms, walls, openings, slabs, stairs, furniture, materials),
instantiated in `src/config/aureliaConfig.ts` and validated by
`src/schemas/houseSchema.ts`. **The 2D parser's job is to produce a valid
`HouseConfig`.** All HouseConfig dimensions are in **feet**.

## Open decisions (do not guess these)

- V1 input is DXF (ASCII). PDF/image are later phases.
- TODO(Aham): one real AutoCAD DXF sample to validate layer conventions.
- Default wall height 10 ft, thickness 0.75 ft (assumed, user-adjustable).
- Build/test in this repo root: `npm run dev`, `npm run build`, `npm test`.

Until these are filled in, ask Aham instead of assuming.

## Non-negotiables: exact geometry

- Source coordinates and dimensions are the source of truth. Never move,
  resize, or invent walls, rooms, or openings to make a render look better.
- AI image generation must never substitute for geometry. It may only be
  used, if at all, for materials/textures — never for layout.
- HouseConfig units are feet. Every conversion from source units must be
  explicit and recorded (scale factor + how it was determined).
- If scale, a wall, or an opening is ambiguous, flag it for user
  confirmation/correction. Do not silently guess.
- Distinguish clearly in UI and docs: parsed from source vs. assumed
  default vs. user-corrected.

## Pipeline (build in this order)

1. Parse the 2D file into a valid `HouseConfig` (`src/house.ts`, mirroring
   the Archviz3D viewer's type contract).
2. Validate the plan model and surface ambiguities for correction.
3. Extrude walls to 3D, cut door/window openings, add floor/ceiling.
4. Walkthrough viewer (first-person controls, collision basics, mobile
   touch) — Three.js unless Aham decides otherwise.
5. Only then: materials, furniture, lighting, polish.

Do not start a later stage while an earlier stage is unverified.

## How agents work together

- Jarvis + Aham decide scope and write one scoped task at a time in
  `docs/TASK_BOARD.md`. Claude / Antigravity implement exactly that task.
- One task = one small, reviewable change. Do not refactor unrelated code.
- After finishing a task, update `docs/TASK_BOARD.md`: what changed, files
  touched, how it was verified, anything left open.
- Run the project's build/tests before calling a task done; report the
  actual result, including failures.
- Push only to this repo, and only work Aham has asked for. Never write to
  the live `Archviz3D` repo. Deploy only when Aham asks.
- Never commit secrets: no `.env`, API keys, or credentials in git.
  Keep `node_modules`, `.venv`, build output, datasets, and model weights
  out of git.
- When a decision in this file or the plan changes, update the file in the
  same change so every agent stays in sync.
