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
  materials: MaterialDef[];
}

export interface BuildOptions {
  projectName: string;
  /** Extra multiplier the user confirmed on the correction screen. */
  scaleMultiplier: number;
  wallHeightFt: number;
  wallThicknessFt: number;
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
      id: `wall-${i + 1}`,
      levelId: 'gf',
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
    const mid: Point2D = [(seg.start[0] + seg.end[0]) / 2, (seg.start[1] + seg.end[1]) / 2];
    let best = -1;
    let bestDist = Infinity;
    let bestT = 0;
    wallSegs.forEach((w, i) => {
      const { dist, t } = distToSegment(mid[0], mid[1], w);
      if (dist < bestDist) { bestDist = dist; best = i; bestT = t; }
    });
    const openingWidth = Math.hypot(seg.end[0] - seg.start[0], seg.end[1] - seg.start[1]);
    if (best < 0 || bestDist > 1.5) {
      warnings.push(`${type} opening ${index + 1} is not on any wall (nearest wall ${bestDist.toFixed(2)} ft away) — skipped.`);
      return;
    }
    const wall = walls[best];
    const wallLen = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]);
    const offset = Math.max(0, Math.min(wallLen - openingWidth, bestT * wallLen - openingWidth / 2));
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
  if (openings.length > 0) {
    warnings.push('Door height (7 ft) and window height/sill (4 ft / 3 ft) are assumed defaults — a 2D plan does not carry them.');
  }

  const rooms: RoomConfig[] = parsed.labels.map((label, i) => {
    const x = label.at[0] * m - minX;
    const z = label.at[1] * m - minZ;
    return {
      id: `room-${i + 1}`,
      name: label.text,
      levelId: 'gf',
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
      id: 'gf', name: 'Ground Floor', shortName: 'GF', elevation: 0,
      ceilingElevation: opts.wallHeightFt, clearHeight: opts.wallHeightFt,
      slabThickness: 0.5, dollhouseCutOffset: 4,
    }],
    rooms,
    walls,
    openings,
    slabs: [
      {
        id: 'slab-floor', levelId: 'gf', elevation: 0, thickness: 0.5,
        outerPolygon: [[0, 0], [width, 0], [width, depth], [0, depth]],
        cutouts: [], topMaterial: 'floor', bottomMaterial: 'slab',
      },
      {
        id: 'slab-roof', levelId: 'gf', elevation: opts.wallHeightFt + 0.5, thickness: 0.5,
        outerPolygon: [[0, 0], [width, 0], [width, depth], [0, depth]],
        cutouts: [], topMaterial: 'slab', bottomMaterial: 'wall-interior',
      },
    ],
    stairs: [],
    furniture: [],
    materials: DEFAULT_MATERIALS,
  };

  return { config, warnings, bounds: { minX: 0, minZ: 0, maxX: width, maxZ: depth } };
}
