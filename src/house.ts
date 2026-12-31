/**
 * HouseConfig — the data contract the ArchViz viewer renders.
 * Mirrors aurelia-villa/src/types/house.ts in multhazim1765/Archviz3D.
 * All dimensions are in FEET. Coordinates: x east, z south (plan y -> z).
 */
import type { ParsedDxf, Segment } from './dxf';

export type Point2D = [number, number];
export type RectZone = [number, number, number, number]; // [x, z, width, depth]

export interface LevelConfig {
  id: string;
  name: string;
  shortName: string;
  elevation: number;
  ceilingElevation: number;
  clearHeight: number;
  slabThickness: number;
  dollhouseCutOffset: number;
}

export interface RoomConfig {
  id: string;
  name: string;
  levelId: string;
  category: 'living' | 'bedroom' | 'bathroom' | 'kitchen' | 'circulation' | 'outdoor' | 'service' | 'void';
  zone: RectZone;
  polygon?: Point2D[];
  floorMaterial: string;
  wallMaterial: string;
  netAreaSqFt: number;
  finishedDimensions: string;
  spawnPoint: [number, number, number];
  furnitureSummary: string;
  isVoid?: boolean;
  isOutdoor?: boolean;
}

export type OpeningType = 'door' | 'double-door' | 'sliding-door' | 'window' | 'archway' | 'ventilation';

export interface OpeningConfig {
  id: string;
  wallId: string;
  type: OpeningType;
  offset: number;
  width: number;
  height: number;
  sillHeight: number;
  swingDirection?: 'in' | 'out' | 'left' | 'right' | 'none';
  frameMaterial?: string;
  panelMaterial?: string;
}

export interface WallConfig {
  id: string;
  levelId: string;
  start: Point2D;
  end: Point2D;
  thickness: number;
  height: number;
  baseElevation?: number;
  interiorMaterial: string;
  exteriorMaterial: string;
  isExterior: boolean;
  isParapet?: boolean;
}

export interface SlabConfig {
  id: string;
  levelId: string;
  elevation: number;
  thickness: number;
  outerPolygon: Point2D[];
  cutouts: Point2D[][];
  topMaterial: string;
  bottomMaterial: string;
}

export interface DetailConfig {
  id: string;
  levelId: string;
  kind: 'stair-step' | 'fixture' | 'railing' | 'column' | 'furniture' | 'garden' | 'tree' | 'pool';
  color?: string;
  label?: string;
  start: Point2D;
  end: Point2D;
  /** Top height above the level floor, feet. */
  height: number;
  /** Box depth across the segment, feet. */
  depth: number;
  baseElevation: number;
}

export interface MaterialDef {
  id: string;
  name: string;
  color: string;
  roughness: number;
  metalness: number;
  opacity?: number;
  transparent?: boolean;
  textureType?: 'plaster' | 'wood-teak' | 'wood-oak' | 'marble' | 'stone' | 'tile' | 'grass' | 'asphalt' | 'pavers' | 'fabric' | 'solar' | 'none';
  textureRepeat?: [number, number];
}

export interface HouseConfig {
  project: { id: string; name: string; product: string; company: string; version: string; checksum?: string };
  site: {
    plotWidth: number; plotDepth: number; buildingWidth: number; buildingDepth: number;
    frontSetback: number; rearSetback: number; leftSetback: number; rightSetback: number;
    facing: 'east' | 'west' | 'north' | 'south';
  };
  levels: LevelConfig[];
  rooms: RoomConfig[];
  walls: WallConfig[];
  openings: OpeningConfig[];
  slabs: SlabConfig[];
  stairs: unknown[];
  furniture: unknown[];
  /** Minute details from the diagram: stair steps, fixtures, railings, columns. */
  details: DetailConfig[];
  roofType?: 'flat' | 'terrace' | 'pitched';
  materialTheme?: string;
  materials: MaterialDef[];
}

export interface BuildOptions {
  projectName: string;
  /** Extra multiplier the user confirmed on the correction screen. */
  scaleMultiplier: number;
  wallHeightFt: number;
  wallThicknessFt: number;
  levelId?: string;
  levelName?: string;
  elevationFt?: number;
}

export interface BuildResult {
  config: HouseConfig;
  warnings: string[];
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
}

const DEFAULT_MATERIALS: MaterialDef[] = [
  { id: 'wall-interior', name: 'Interior plaster', color: '#f2ede4', roughness: 0.9, metalness: 0, textureType: 'plaster' },
  { id: 'wall-exterior', name: 'Exterior plaster', color: '#e8e2d4', roughness: 0.95, metalness: 0, textureType: 'plaster' },
  { id: 'floor', name: 'Floor tile', color: '#b8a88f', roughness: 0.6, metalness: 0, textureType: 'tile' },
  { id: 'slab', name: 'Concrete slab', color: '#9a968e', roughness: 1, metalness: 0, textureType: 'stone' },
];

function distToSegment(px: number, pz: number, s: Segment): { dist: number; t: number } {
  const [x1, z1] = s.start;
  const [x2, z2] = s.end;
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len2 = dx * dx + dz * dz;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / len2));
  const cx = x1 + t * dx;
  const cz = z1 + t * dz;
  return { dist: Math.hypot(px - cx, pz - cz), t };
}

/** Merge collinear, touching wall segments so openings attach cleanly. */
export function mergeCollinear(segments: Segment[]): Segment[] {
  const segs = segments.map((s) => ({ ...s, start: [...s.start] as Point2D, end: [...s.end] as Point2D }));
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < segs.length; i++) {
      for (let j = i + 1; j < segs.length; j++) {
        const a = segs[i];
        const b = segs[j];
        const adx = a.end[0] - a.start[0];
        const adz = a.end[1] - a.start[1];
        const bdx = b.end[0] - b.start[0];
        const bdz = b.end[1] - b.start[1];
        const alen = Math.hypot(adx, adz);
        const blen = Math.hypot(bdx, bdz);
        if (alen === 0 || blen === 0) continue;
        const cross = Math.abs((adx * bdz - adz * bdx) / (alen * blen));
        if (cross > 0.01) continue; // not parallel
        // b's endpoints must lie on a's line
        if (distToSegment(b.start[0], b.start[1], { ...a, end: [a.start[0] + adx * 100, a.start[1] + adz * 100] }).dist > 0.05) continue;
        const ends: Array<[number, number]> = [a.start, a.end, b.start, b.end];
        // touching or overlapping along the line?
        const proj = ends.map(([x, z]) => ((x - a.start[0]) * adx + (z - a.start[1]) * adz) / alen);
        const aRange: [number, number] = [Math.min(proj[0], proj[1]), Math.max(proj[0], proj[1])];
        const bRange: [number, number] = [Math.min(proj[2], proj[3]), Math.max(proj[2], proj[3])];
        if (bRange[0] > aRange[1] + 0.05 || aRange[0] > bRange[1] + 0.05) continue;
        const lo = ends[proj.indexOf(Math.min(...proj))];
        const hi = ends[proj.indexOf(Math.max(...proj))];
        segs[i] = { start: lo, end: hi, layer: a.layer };
        segs.splice(j, 1);
        merged = true;
        break outer;
      }
    }
  }
  return segs;
}

export function buildHouseConfig(parsed: ParsedDxf, opts: BuildOptions): BuildResult {
  const warnings = [...parsed.warnings];
  const m = opts.scaleMultiplier;
  const scaleSeg = (s: Segment): Segment => ({
    layer: s.layer,
    start: [s.start[0] * m, s.start[1] * m],
    end: [s.end[0] * m, s.end[1] * m],
  });

  const rawWalls = parsed.walls.map(scaleSeg);
  if (rawWalls.length === 0) throw new Error('No wall segments found in this DXF. Put walls on a WALL layer and try again.');
  const merged = mergeCollinear(rawWalls);
  if (merged.length < rawWalls.length) {
    warnings.push(`Merged ${rawWalls.length} wall segments into ${merged.length} continuous walls.`);
  }

  // Normalise so the plan's min corner sits at (0,0); plan y becomes z.
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const s of merged) {
    for (const [x, z] of [s.start, s.end]) {
      minX = Math.min(minX, x); minZ = Math.min(minZ, z);
      maxX = Math.max(maxX, x); maxZ = Math.max(maxZ, z);
    }
  }
  const shift = (s: Segment): Segment => ({
    layer: s.layer,
    start: [s.start[0] - minX, s.start[1] - minZ],
    end: [s.end[0] - minX, s.end[1] - minZ],
  });
  const wallSegs = merged.map(shift);
  const width = maxX - minX;
  const depth = maxZ - minZ;

  const walls: WallConfig[] = wallSegs.map((s, i) => {
    const onBoundary =
      (Math.abs(s.start[0]) < 0.1 && Math.abs(s.end[0]) < 0.1) ||
      (Math.abs(s.start[0] - width) < 0.1 && Math.abs(s.end[0] - width) < 0.1) ||
      (Math.abs(s.start[1]) < 0.1 && Math.abs(s.end[1]) < 0.1) ||
      (Math.abs(s.start[1] - depth) < 0.1 && Math.abs(s.end[1] - depth) < 0.1);
    return {
      id: `${opts.levelId ?? 'gf'}-wall-${i + 1}`,
      levelId: opts.levelId ?? 'gf',
      baseElevation: opts.elevationFt ?? 0,
      start: s.start,
      end: s.end,
      thickness: opts.wallThicknessFt,
      height: opts.wallHeightFt,
      interiorMaterial: 'wall-interior',
      exteriorMaterial: 'wall-exterior',
      isExterior: onBoundary,
    };
  });

  const openings: OpeningConfig[] = [];
  const attach = (segRaw: Segment, type: 'door' | 'window', index: number) => {
    const seg = shift(scaleSeg(segRaw));
    const openingWidth = Math.hypot(seg.end[0] - seg.start[0], seg.end[1] - seg.start[1]);
    if (openingWidth < 0.3) return; // symbol tick, not an opening
    const mid: Point2D = [(seg.start[0] + seg.end[0]) / 2, (seg.start[1] + seg.end[1]) / 2];
    // Openings often sit in a gap between wall segments, so match against
    // the wall's line (perpendicular distance), not just the segment.
    // Door leaf lines are perpendicular: match by their hinge endpoint.
    const probes: Point2D[] = type === 'door' ? [mid, seg.start, seg.end] : [mid];
    let best = -1;
    let bestPerp = Infinity;
    let bestProj = 0;
    wallSegs.forEach((w, i) => {
      const dx = w.end[0] - w.start[0];
      const dz = w.end[1] - w.start[1];
      const len = Math.hypot(dx, dz);
      if (len === 0) return;
      for (const probe of probes) {
        const proj = ((probe[0] - w.start[0]) * dx + (probe[1] - w.start[1]) * dz) / len;
        const perp = Math.abs(((probe[0] - w.start[0]) * dz - (probe[1] - w.start[1]) * dx) / len);
        if (perp < bestPerp && proj > -openingWidth - 1 && proj < len + openingWidth + 1) {
          bestPerp = perp; best = i; bestProj = proj;
        }
      }
    });
    if (best < 0 || bestPerp > 1.5) {
      warnings.push(`${type} opening ${index + 1} is not on any wall (nearest wall line ${bestPerp.toFixed(2)} ft away) — skipped.`);
      return;
    }
    const wall = walls[best];
    const w = wallSegs[best];
    const wallDx = w.end[0] - w.start[0];
    const wallDz = w.end[1] - w.start[1];
    const wallLen = Math.hypot(wallDx, wallDz);
    const segDx = seg.end[0] - seg.start[0];
    const segDz = seg.end[1] - seg.start[1];
    const cross = Math.abs((segDx * wallDz - segDz * wallDx) / (openingWidth * wallLen || 1));
    let offset: number;
    if (type === 'door' && cross > 0.3) {
      // Hinge point is the endpoint closest to the wall line; the opening
      // runs along the wall from the hinge, away from the wall segment.
      const hinge = [seg.start, seg.end].sort(
        (a, b) => distToSegment(a[0], a[1], w).dist - distToSegment(b[0], b[1], w).dist,
      )[0];
      const hingeAt = ((hinge[0] - w.start[0]) * wallDx + (hinge[1] - w.start[1]) * wallDz) / wallLen;
      offset = hingeAt >= wallLen - 0.1 ? hingeAt : hingeAt - openingWidth;
    } else {
      offset = bestProj - openingWidth / 2;
    }
    // Extend the wall across the opening gap so the cut lands on it; the
    // opening itself keeps the gap open in the 3D view.
    const ux = wallDx / wallLen;
    const uz = wallDz / wallLen;
    if (offset < 0) {
      const shiftBy = -offset;
      w.start = [w.start[0] - ux * shiftBy, w.start[1] - uz * shiftBy];
      wall.start = w.start;
      offset = 0;
      // Earlier openings on this wall shift with its start.
      for (const o of openings) if (o.wallId === wall.id) o.offset += shiftBy;
    }
    const newLen = Math.hypot(w.end[0] - w.start[0], w.end[1] - w.start[1]);
    if (offset + openingWidth > newLen) {
      const extendBy = offset + openingWidth - newLen;
      w.end = [w.end[0] + ux * extendBy, w.end[1] + uz * extendBy];
      wall.end = w.end;
    }
    openings.push({
      id: `${type}-${index + 1}`,
      wallId: wall.id,
      type,
      offset,
      width: openingWidth,
      height: type === 'door' ? 7 : 4,
      sillHeight: type === 'door' ? 0 : 3,
      swingDirection: type === 'door' ? 'in' : 'none',
    });
  };
  parsed.doors.forEach((s, i) => attach(s, 'door', i));
  parsed.windows.forEach((s, i) => attach(s, 'window', i));
  // Window/door symbols draw several lines per opening — collapse overlaps
  // on the same wall, keeping the widest.
  openings.sort((a, b) => b.width - a.width);
  for (let i = openings.length - 1; i >= 0; i--) {
    const o = openings[i];
    const dup = openings.some(
      (p, j) => j < i && p.wallId === o.wallId && p.type === o.type &&
        o.offset < p.offset + p.width - 0.1 && p.offset < o.offset + o.width - 0.1,
    );
    if (dup) openings.splice(i, 1);
  }
  if (openings.length > 0) {
    warnings.push('Door height (7 ft) and window height/sill (4 ft / 3 ft) are assumed defaults — a 2D plan does not carry them.');
  }

  const rooms: RoomConfig[] = parsed.labels.map((label, i) => {
    const x = label.at[0] * m - minX;
    const z = label.at[1] * m - minZ;
    return {
      id: `${opts.levelId ?? 'gf'}-room-${i + 1}`,
      name: label.text,
      levelId: opts.levelId ?? 'gf',
      category: 'living',
      zone: [Math.max(0, x - 2), Math.max(0, z - 2), 4, 4],
      floorMaterial: 'floor',
      wallMaterial: 'wall-interior',
      netAreaSqFt: 0,
      finishedDimensions: '',
      spawnPoint: [x, 0, z],
      furnitureSummary: '',
    };
  });
  if (rooms.length > 0) warnings.push('Room names came from plan text labels; room zones/areas are placeholders until room detection lands.');

  // Minute details: stair treads, fixtures, railings, columns.
  const levelId = opts.levelId ?? 'gf';
  const elevation = opts.elevationFt ?? 0;
  const details: DetailConfig[] = [];
  const detailSegs = (parsed.details ?? []).filter((s) => !/HIDDEN/i.test(s.layer));
  const usedInStair = new Set<Segment>();
  // Stair flights: clusters of parallel, equally spaced tread lines.
  const treadCandidates = detailSegs.filter((s) => {
    const len = Math.hypot(s.end[0] - s.start[0], s.end[1] - s.start[1]);
    return len >= 2 && len <= 14;
  });
  const byAngle = new Map<number, Segment[]>();
  for (const s of treadCandidates) {
    const ang = Math.atan2(s.end[1] - s.start[1], s.end[0] - s.start[0]);
    const bucket = Math.round(((ang + Math.PI) % Math.PI) / (Math.PI / 12));
    const arr = byAngle.get(bucket) ?? [];
    arr.push(s);
    byAngle.set(bucket, arr);
  }
  for (const group of byAngle.values()) {
    if (group.length < 4) continue;
    const s0 = group[0];
    const dx = s0.end[0] - s0.start[0];
    const dz = s0.end[1] - s0.start[1];
    const len0 = Math.hypot(dx, dz);
    const px = -dz / len0;
    const pz = dx / len0;
    const sorted = [...group].sort((a, b) =>
      (a.start[0] * px + a.start[1] * pz) - (b.start[0] * px + b.start[1] * pz));
    let run: Segment[] = [sorted[0]];
    const flushRun = () => {
      if (run.length >= 4) {
        run.forEach((s, i) => {
          usedInStair.add(s);
          details.push({
            id: `${levelId}-step-${details.length + 1}`, levelId, kind: 'stair-step',
            start: [s.start[0] * m - minX, s.start[1] * m - minZ],
            end: [s.end[0] * m - minX, s.end[1] * m - minZ],
            height: Math.min((i + 1) * 0.55, opts.wallHeightFt),
            depth: 0.95, baseElevation: elevation,
          });
        });
        warnings.push(`Stair flight detected: ${run.length} steps built in 3D (riser assumed 0.55 ft).`);
      }
      run = [];
    };
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const cur = sorted[i];
      const spacing = Math.abs((cur.start[0] - prev.start[0]) * px + (cur.start[1] - prev.start[1]) * pz) * m;
      const overlap = Math.min(
        Math.max(prev.start[0], prev.end[0]), Math.max(cur.start[0], cur.end[0]),
      ) - Math.max(Math.min(prev.start[0], prev.end[0]), Math.min(cur.start[0], cur.end[0]));
      if (spacing >= 0.55 && spacing <= 1.35 && overlap > 1) run.push(cur);
      else { flushRun(); run = [cur]; }
    }
    flushRun();
  }
  // Remaining detail lines: fixtures / railings / columns by layer + size.
  for (const s of detailSegs) {
    if (usedInStair.has(s)) continue;
    const len = Math.hypot(s.end[0] - s.start[0], s.end[1] - s.start[1]) * m;
    const layer = s.layer.toUpperCase();
    let kind: DetailConfig['kind'] | null = null;
    let height = 2.6;
    if (/COLUMN|COL/.test(layer)) { kind = 'column'; height = opts.wallHeightFt; }
    else if (/RAIL|BALUST/.test(layer)) { kind = 'railing'; height = 3.5; }
    else if (/STAIR|STEP/.test(layer)) { kind = 'fixture'; height = 0.55; }
    else if (/POOL|WATER/.test(layer)) { kind = 'pool'; height = 0.4; }
    else if (/GARDEN|LANDSCAPE|LAWN|GREEN|SITE/.test(layer)) { kind = 'garden'; height = 0.35; }
    else if (/FURN|BED|SOFA|TABLE|CHAIR|WARDROBE/.test(layer) && len <= 16) {
      kind = 'furniture';
      const mid: [number, number] = [(s.start[0] + s.end[0]) / 2, (s.start[1] + s.end[1]) / 2];
      const near = parsed.labels
        .map((l) => ({ l, d: Math.hypot(l.at[0] - mid[0], l.at[1] - mid[1]) }))
        .sort((a, b) => a.d - b.d)[0];
      const name = near && near.d < 7 ? near.l.text.toUpperCase() : layer;
      height = /WARDROBE|SHELF/.test(name) ? 6.5 : /BED/.test(name) ? 1.9 : /SOFA/.test(name) ? 2.6
        : /DINING|TABLE|DESK/.test(name) ? 2.5 : /TV/.test(name) ? 2 : 2.3;
    }
    else if (/FIXT|SANIT|KITCH|COUNTER/.test(layer) && len <= 12) kind = 'fixture';
    else if (len >= 1 && len <= 5) kind = 'fixture'; // small minute lines: counters, sanitary, shelves
    if (!kind) continue; // long lines are parking/driveway/annotation, not objects
    details.push({
      id: `${levelId}-detail-${details.length + 1}`, levelId, kind,
      start: [s.start[0] * m - minX, s.start[1] * m - minZ],
      end: [s.end[0] * m - minX, s.end[1] * m - minZ],
      height, depth: kind === 'column' ? 1 : kind === 'furniture' ? 0.9 : kind === 'garden' ? 0.8 : 0.35, baseElevation: elevation,
    });
  }

  // Group furniture line-work into pieces (sofa/bed/table footprints),
  // instead of one chunky box per line.
  {
    const furn = details.filter((x) => x.kind === 'furniture' || x.kind === 'pool');
    const rest = details.filter((x) => x.kind !== 'furniture' && x.kind !== 'pool');
    const cell = 7;
    const groups = new Map<string, typeof furn>();
    for (const f of furn) {
      const cx = Math.floor(((f.start[0] + f.end[0]) / 2) / cell);
      const cz = Math.floor(((f.start[1] + f.end[1]) / 2) / cell);
      const key = `${cx},${cz}`;
      const arr = groups.get(key) ?? [];
      arr.push(f);
      groups.set(key, arr);
    }
    const pieces: typeof furn = [];
    for (const group of groups.values()) {
      // connected components by bbox proximity within the cell
      const used = new Set<number>();
      for (let i = 0; i < group.length; i++) {
        if (used.has(i)) continue;
        const comp = [group[i]];
        used.add(i);
        let grew = true;
        while (grew) {
          grew = false;
          const xs = comp.flatMap((x) => [x.start[0], x.end[0]]);
          const zs = comp.flatMap((x) => [x.start[1], x.end[1]]);
          const [x0, x1, z0, z1] = [Math.min(...xs) - 0.7, Math.max(...xs) + 0.7, Math.min(...zs) - 0.7, Math.max(...zs) + 0.7];
          if (x1 - x0 > 13 || z1 - z0 > 13) break;
          for (let j = 0; j < group.length; j++) {
            if (used.has(j)) continue;
            const mx = (group[j].start[0] + group[j].end[0]) / 2;
            const mz = (group[j].start[1] + group[j].end[1]) / 2;
            if (mx >= x0 && mx <= x1 && mz >= z0 && mz <= z1) { comp.push(group[j]); used.add(j); grew = true; }
          }
        }
        const xs = comp.flatMap((x) => [x.start[0], x.end[0]]);
        const zs = comp.flatMap((x) => [x.start[1], x.end[1]]);
        const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
        const bw = Math.max(0.8, x1 - x0);
        const bd = Math.max(0.8, z1 - z0);
        if (bw > 14 || bd > 14) { pieces.push(...comp); continue; }
        const horizontal = bw >= bd;
        pieces.push({
          id: `${levelId}-${comp[0].kind}-${pieces.length + 1}`, levelId, kind: comp[0].kind,
          start: horizontal ? [x0, (z0 + z1) / 2] : [(x0 + x1) / 2, z0],
          end: horizontal ? [x1, (z0 + z1) / 2] : [(x0 + x1) / 2, z1],
          height: Math.max(...comp.map((x) => x.height)),
          depth: horizontal ? bd : bw,
          baseElevation: elevation,
        });
      }
    }
    details.length = 0;
    details.push(...rest, ...pieces);
  }
  for (const c of parsed.circles ?? []) {
    const layer = c.layer.toUpperCase();
    const isTree = /TREE|GARDEN|LANDSCAPE|PLANT/.test(layer);
    const isColumn = /COLUMN|COL/.test(layer);
    if (!isTree && !isColumn) continue;
    details.push({
      id: `${levelId}-${isTree ? 'tree' : 'column'}-${details.length + 1}`, levelId,
      kind: isTree ? 'tree' : 'column',
      start: [c.center[0] * m - minX - c.radius * m, c.center[1] * m - minZ],
      end: [c.center[0] * m - minX + c.radius * m, c.center[1] * m - minZ],
      height: isTree ? 9 : opts.wallHeightFt,
      depth: Math.max(0.6, c.radius * 2 * m), baseElevation: elevation,
      label: isTree ? 'Tree' : 'Column',
    });
  }
  const furnCount = details.filter((x) => x.kind === 'furniture').length;
  if (furnCount) warnings.push(`Furniture from 2D: ${furnCount} piece(s) built in 3D.`);
  const gardenCount = details.filter((x) => x.kind === 'garden' || x.kind === 'tree').length;
  if (gardenCount) warnings.push(`Garden from 2D: ${gardenCount} element(s) built in 3D.`);

  const config: HouseConfig = {
    project: {
      id: 'generated-plan',
      name: opts.projectName,
      product: 'VMAKITEC ArchViz Converter',
      company: 'VMAKITEC Services and Tech Solutions',
      version: '0.1.0',
    },
    site: {
      plotWidth: width, plotDepth: depth, buildingWidth: width, buildingDepth: depth,
      frontSetback: 0, rearSetback: 0, leftSetback: 0, rightSetback: 0, facing: 'east',
    },
    levels: [{
      id: opts.levelId ?? 'gf', name: opts.levelName ?? 'Ground Floor',
      shortName: (opts.levelId ?? 'gf').toUpperCase(), elevation: opts.elevationFt ?? 0,
      ceilingElevation: (opts.elevationFt ?? 0) + opts.wallHeightFt, clearHeight: opts.wallHeightFt,
      slabThickness: 0.5, dollhouseCutOffset: 4,
    }],
    rooms,
    walls,
    openings,
    slabs: [
      {
        id: `${opts.levelId ?? 'gf'}-slab-floor`, levelId: opts.levelId ?? 'gf', elevation: opts.elevationFt ?? 0, thickness: 0.5,
        outerPolygon: [[0, 0], [width, 0], [width, depth], [0, depth]],
        cutouts: [], topMaterial: 'floor', bottomMaterial: 'slab',
      },
      {
        id: `${opts.levelId ?? 'gf'}-slab-roof`, levelId: opts.levelId ?? 'gf', elevation: (opts.elevationFt ?? 0) + opts.wallHeightFt + 0.5, thickness: 0.5,
        outerPolygon: [[0, 0], [width, 0], [width, depth], [0, depth]],
        cutouts: [], topMaterial: 'slab', bottomMaterial: 'wall-interior',
      },
    ],
    stairs: [],
    furniture: [],
    details,
    materials: DEFAULT_MATERIALS,
  };

  return { config, warnings, bounds: { minX: 0, minZ: 0, maxX: width, maxZ: depth } };
}

export interface FloorInput { parsed: ParsedDxf; name: string }

/**
 * Stack one DXF per floor into a multi-level building (big buildings:
 * ground + upper floors + optional open terrace with parapet on top).
 * Floors are aligned at their min corner; floor-to-floor height is the
 * wall height + slab. Stair cores are not inferred yet.
 */
export function buildBuildingConfig(
  floors: FloorInput[],
  opts: BuildOptions & { terrace?: boolean; roofType?: 'flat' | 'terrace' | 'pitched' },
): BuildResult {
  if (floors.length === 0) throw new Error('Upload at least one floor plan DXF.');
  const floorHeight = opts.wallHeightFt + 0.5;
  const built = floors.map((floor, i) =>
    buildHouseConfig(floor.parsed, {
      ...opts,
      levelId: i === 0 ? 'gf' : `f${i}`,
      levelName: i === 0 ? 'Ground Floor' : `Floor ${i}`,
      elevationFt: i * floorHeight,
    }),
  );
  const warnings = built.flatMap((b, i) => b.warnings.map((w) => `${floors[i].name}: ${w}`));
  const width = Math.max(...built.map((b) => b.config.site.buildingWidth));
  const depth = Math.max(...built.map((b) => b.config.site.buildingDepth));
  const top = built[built.length - 1].config;
  const roofElevation = (floors.length - 1) * floorHeight + opts.wallHeightFt + 0.5;

  const slabs = built.flatMap((b, i) =>
    b.config.slabs.filter((s) => i === built.length - 1 || !s.id.endsWith('slab-roof')),
  );
  const walls = built.flatMap((b) => b.config.walls);
  const levels = built.flatMap((b) => b.config.levels);
  if (opts.terrace) {
    levels.push({
      id: 'terrace', name: 'Terrace', shortName: 'TER', elevation: roofElevation,
      ceilingElevation: roofElevation + 3.5, clearHeight: 3.5, slabThickness: 0.5, dollhouseCutOffset: 2,
    });
    const tw = top.site.buildingWidth;
    const td = top.site.buildingDepth;
    const parapet: Array<[Point2D, Point2D]> = [
      [[0, 0], [tw, 0]], [[tw, 0], [tw, td]], [[tw, td], [0, td]], [[0, td], [0, 0]],
    ];
    parapet.forEach(([start, end], i) => walls.push({
      id: `terrace-parapet-${i + 1}`, levelId: 'terrace', start, end,
      thickness: 0.75, height: 3.5, baseElevation: roofElevation,
      interiorMaterial: 'wall-interior', exteriorMaterial: 'wall-exterior',
      isExterior: true, isParapet: true,
    }));
    warnings.push('Terrace added: open slab with 3.5 ft parapet. Stair/lift core to terrace is not inferred yet.');
  }
  if (floors.length > 1) warnings.push('Floors aligned at their min corner. Stair/lift cores between floors are not inferred yet.');

  const config: HouseConfig = {
    ...top,
    project: { ...top.project, name: opts.projectName },
    site: { ...top.site, plotWidth: width, plotDepth: depth, buildingWidth: width, buildingDepth: depth },
    levels,
    rooms: built.flatMap((b) => b.config.rooms),
    walls,
    openings: built.flatMap((b) => b.config.openings),
    details: built.flatMap((b) => b.config.details),
    roofType: opts.roofType ?? (opts.terrace ? 'terrace' : 'flat'),
    slabs,
  };
  return { config, warnings, bounds: { minX: 0, minZ: 0, maxX: width, maxZ: depth } };
}
