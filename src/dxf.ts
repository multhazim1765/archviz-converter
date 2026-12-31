/**
 * Minimal ASCII DXF parser for floor plans.
 *
 * Reads the entity types a 2D house plan actually uses — LINE,
 * LWPOLYLINE, POLYLINE/VERTEX, ARC, TEXT/MTEXT — plus the $INSUNITS
 * header so coordinates can be converted to feet explicitly.
 * Binary DXF and DWG are not supported (DWG needs a converter first).
 */

export interface Segment {
  start: [number, number];
  end: [number, number];
  layer: string;
}

export interface PlanLabel {
  text: string;
  at: [number, number];
  layer: string;
}

export interface ParsedDxf {
  /** Wall-candidate segments, in feet. */
  walls: Segment[];
  /** Door opening segments (from door layers), in feet. */
  doors: Segment[];
  /** Window opening segments (from window layers), in feet. */
  windows: Segment[];
  labels: PlanLabel[];
  /** Minute-detail segments: stairs, columns, fixtures, railings (non-wall layers). */
  details: Segment[];
  /** Factor applied to raw DXF units to get feet. */
  unitFactorToFeet: number;
  /** How the unit factor was determined. */
  unitSource: 'dxf-insunits' | 'assumed-feet';
  warnings: string[];
}

const INSUNITS_TO_FEET: Record<number, number> = {
  1: 1 / 12, // inches
  2: 1, // feet
  4: 1 / 304.8, // millimetres
  5: 1 / 30.48, // centimetres
  6: 3.280839895, // metres
};

function layerKind(layer: string): 'wall' | 'door' | 'window' | 'other' {
  const l = layer.toUpperCase();
  if (l.includes('PATT') || l.includes('HATCH') || l.includes('BORDER') || l.includes('GRID')) return 'other';
  if (/(^|[-_ ])(DOOR|DR)([-_ ]|$)/.test(l) || l.includes('DOOR')) return 'door';
  if (l.includes('WINDOW') || l.includes('OPEN') || l.includes('GLAZ') || /(^|[-_ ])WIN([-_ ]|$)/.test(l)) return 'window';
  if (l.includes('WALL')) return 'wall';
  return 'other';
}

interface RawEntity {
  type: string;
  codes: Map<number, string[]>;
}

function pushCode(e: RawEntity, code: number, value: string) {
  const arr = e.codes.get(code);
  if (arr) arr.push(value);
  else e.codes.set(code, [value]);
}

function num(e: RawEntity, code: number, fallback = 0): number {
  const v = e.codes.get(code)?.[0];
  const n = v === undefined ? NaN : parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}

function str(e: RawEntity, code: number, fallback = ''): string {
  return e.codes.get(code)?.[0] ?? fallback;
}

/** Split DXF text into (group code, value) pairs. */
function pairs(text: string): Array<[number, string]> {
  const lines = text.split(/\r\n|\r|\n/);
  const out: Array<[number, string]> = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = parseInt(lines[i].trim(), 10);
    if (Number.isNaN(code)) continue;
    out.push([code, lines[i + 1]]);
  }
  return out;
}

export function parseDxf(text: string): ParsedDxf {
  if (!text.includes('SECTION') && !text.includes('ENTITIES')) {
    throw new Error('This does not look like an ASCII DXF file. Binary DXF/DWG must be converted to ASCII DXF first.');
  }
  const all = pairs(text);

  // Header: $INSUNITS
  let insunits: number | undefined;
  for (let i = 0; i < all.length - 1; i++) {
    if (all[i][0] === 9 && all[i][1].trim() === '$INSUNITS') {
      insunits = parseInt(all[i + 1][1].trim(), 10);
      break;
    }
  }

  // Entities + block definitions (real plans often INSERT the plan as a block)
  const entities: RawEntity[] = [];
  const blockDefs = new Map<string, { base: [number, number]; entities: RawEntity[] }>();
  let section = '';
  let current: RawEntity | null = null;
  let currentBlock: { name: string; base: [number, number]; entities: RawEntity[] } | null = null;
  for (let i = 0; i < all.length; i++) {
    const [code, value] = all[i];
    const v = value.trim();
    if (code === 2 && current?.type === 'SECTION') { section = v; continue; }
    if (code === 0) {
      if (v === 'ENDSEC') { section = ''; current = null; currentBlock = null; continue; }
      if (section === 'BLOCKS' && v === 'BLOCK') {
        currentBlock = { name: '', base: [0, 0], entities: [] };
        current = { type: v, codes: new Map() };
        continue;
      }
      if (section === 'BLOCKS' && v === 'ENDBLK') {
        if (currentBlock && currentBlock.name && !currentBlock.name.startsWith('*')) {
          blockDefs.set(currentBlock.name, { base: currentBlock.base, entities: currentBlock.entities });
        }
        currentBlock = null;
        current = null;
        continue;
      }
      current = { type: v, codes: new Map() };
      if (section === 'ENTITIES') entities.push(current);
      else if (section === 'BLOCKS' && currentBlock) currentBlock.entities.push(current);
    } else if (current) {
      pushCode(current, code, value);
      if (currentBlock && current.type === 'BLOCK') {
        if (code === 2) currentBlock.name = v;
        if (code === 10) currentBlock.base[0] = parseFloat(value) || 0;
        if (code === 20) currentBlock.base[1] = parseFloat(value) || 0;
      }
    }
  }

  const warnings: string[] = [];
  const factor = insunits !== undefined ? INSUNITS_TO_FEET[insunits] : undefined;
  const unitFactorToFeet = factor ?? 1;
  const unitSource = factor !== undefined ? 'dxf-insunits' : 'assumed-feet';
  if (factor === undefined) {
    warnings.push(
      insunits === undefined
        ? 'DXF has no $INSUNITS header — coordinates assumed to be feet. Confirm the scale before generating.'
        : `Unsupported $INSUNITS value ${insunits} — coordinates assumed to be feet. Confirm the scale before generating.`,
    );
  }
  const f = (n: number) => n * unitFactorToFeet;

  const wallSegs: Segment[] = [];
  const doorSegs: Segment[] = [];
  const windowSegs: Segment[] = [];
  const otherSegs: Segment[] = [];
  const labels: PlanLabel[] = [];

  const addSegment = (layer: string, x1: number, y1: number, x2: number, y2: number) => {
    const seg: Segment = { start: [f(x1), f(y1)], end: [f(x2), f(y2)], layer };
    const len = Math.hypot(seg.end[0] - seg.start[0], seg.end[1] - seg.start[1]);
    if (len < 0.01) return; // degenerate
    switch (layerKind(layer)) {
      case 'wall': wallSegs.push(seg); break;
      case 'door': doorSegs.push(seg); break;
      case 'window': windowSegs.push(seg); break;
      default: otherSegs.push(seg);
    }
  };

  /**
   * Real plans draw walls/openings as thin closed rectangles (double-line
   * walls). Collapse those to their centreline so one wall = one segment.
   */
  const addPolyline = (layer: string, rawPts: Array<[number, number]>, closed: boolean) => {
    const pts = rawPts.map(([x, y]) => [f(x), f(y)] as [number, number]);
    if (closed && pts.length === 4) {
      const side = (a: [number, number], b: [number, number]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
      const s0 = side(pts[0], pts[1]);
      const s1 = side(pts[1], pts[2]);
      const short = Math.min(s0, s1);
      const long = Math.max(s0, s1);
      if (short > 0.01 && short <= 2.2 && long >= 1.8 * short) {
        const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const [a, b] = s0 < s1 ? [mid(pts[0], pts[1]), mid(pts[2], pts[3])] : [mid(pts[1], pts[2]), mid(pts[3], pts[0])];
        addSegment(layer, a[0] / unitFactorToFeet, a[1] / unitFactorToFeet, b[0] / unitFactorToFeet, b[1] / unitFactorToFeet);
        return;
      }
    }
    for (let i = 0; i + 1 < rawPts.length; i++) addSegment(layer, ...rawPts[i], ...rawPts[i + 1]);
    if (closed && rawPts.length > 2) addSegment(layer, ...rawPts[rawPts.length - 1], ...rawPts[0]);
  };

  let polylineLayer: string | null = null;
  let polylinePoints: Array<[number, number]> = [];
  const flushPolyline = (closed: boolean) => {
    if (polylineLayer === null) return;
    addPolyline(polylineLayer, polylinePoints, closed);
    polylineLayer = null;
    polylinePoints = [];
  };

  type PtFn = (x: number, y: number) => [number, number];
  const processEntities = (list: RawEntity[], xf: PtFn, inheritedLayer: string, depth: number) => {
  for (const e of list) {
    const rawLayer = str(e, 8, '0').trim();
    const layer = rawLayer === '0' && inheritedLayer ? inheritedLayer : rawLayer;
    switch (e.type) {
      case 'LINE':
        flushPolyline(false);
        addSegment(layer, ...xf(num(e, 10), num(e, 20)), ...xf(num(e, 11), num(e, 21)));
        break;
      case 'LWPOLYLINE': {
        flushPolyline(false);
        const xs = (e.codes.get(10) ?? []).map((v) => parseFloat(v));
        const ys = (e.codes.get(20) ?? []).map((v) => parseFloat(v));
        const closed = (parseInt(str(e, 70, '0'), 10) & 1) === 1;
        const pts = xs.map((x, i) => xf(x, ys[i] ?? 0));
        addPolyline(layer, pts, closed);
        break;
      }
      case 'POLYLINE':
        flushPolyline(false);
        polylineLayer = layer;
        polylinePoints = [];
        break;
      case 'VERTEX':
        if (polylineLayer !== null) polylinePoints.push(xf(num(e, 10), num(e, 20)));
        break;
      case 'SEQEND':
        flushPolyline(false);
        break;
      case 'TEXT':
      case 'MTEXT': {
        flushPolyline(false);
        const raw = str(e, 1).replace(/\\P/g, ' ').replace(/\{[^}]*\}/g, '').trim();
        // Keep room-name-like labels; drop dimensions, areas, grid bubbles, titles.
        const roomLike =
          raw.length >= 3 && raw.length <= 28 && /[A-Za-z]{3,}/.test(raw) &&
          !/(m²|mm|overall|not for construction|sample plan)/i.test(raw);
        if (roomLike) { const [lx, ly] = xf(num(e, 10), num(e, 20)); labels.push({ text: raw, at: [f(lx), f(ly)], layer }); }
        break;
      }
      case 'INSERT': {
        flushPolyline(false);
        const def = blockDefs.get(str(e, 2).trim());
        if (def && depth < 4) {
          const ix = num(e, 10); const iy = num(e, 20);
          const sx = num(e, 41, 1) || 1; const sy = num(e, 42, 1) || 1;
          const rot = (num(e, 50) * Math.PI) / 180;
          const cos = Math.cos(rot); const sin = Math.sin(rot);
          const child: PtFn = (x, y) => {
            const dx = (x - def.base[0]) * sx;
            const dy = (y - def.base[1]) * sy;
            return xf(ix + dx * cos - dy * sin, iy + dx * sin + dy * cos);
          };
          processEntities(def.entities, child, layer, depth + 1);
        }
        break;
      }
      default:
        break;
    }
  }
  };
  processEntities(entities, (x, y) => [x, y], '', 0);
  flushPolyline(false);

  let walls = wallSegs;
  if (walls.length === 0 && otherSegs.length > 0) {
    walls = otherSegs;
    warnings.push('No WALL layer found — every line was treated as a wall. Check the 2D preview carefully.');
  } else if (otherSegs.length > 0) {
    warnings.push(`${otherSegs.length} line(s) on non-wall layers were ignored.`);
  }
  if (doorSegs.length === 0) warnings.push('No door layer found — no door openings will be cut.');
  if (windowSegs.length === 0) warnings.push('No window layer found — no window openings will be cut.');

  // Drop sheet/title labels that sit outside the plan itself.
  let keptLabels = labels;
  if (walls.length > 0) {
    const xs = walls.flatMap((s) => [s.start[0], s.end[0]]);
    const ys = walls.flatMap((s) => [s.start[1], s.end[1]]);
    const [minX, maxX, minY, maxY] = [Math.min(...xs) - 2, Math.max(...xs) + 2, Math.min(...ys) - 2, Math.max(...ys) + 2];
    keptLabels = labels.filter((l) => l.at[0] >= minX && l.at[0] <= maxX && l.at[1] >= minY && l.at[1] <= maxY);
  }
  const details = otherSegs.filter((s) => !/(DIMS|GRID|BORDER|PATT|HATCH|TEXT|ANNO)/i.test(s.layer));
  return { walls, doors: doorSegs, windows: windowSegs, labels: keptLabels, details, unitFactorToFeet, unitSource, warnings };
}
