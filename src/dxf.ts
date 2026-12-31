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
  if (/(^|[-_ ])(DOOR|DR)([-_ ]|$)/.test(l) || l.includes('DOOR')) return 'door';
  if (l.includes('WINDOW') || /(^|[-_ ])WIN([-_ ]|$)/.test(l)) return 'window';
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

  // Entities
  const entities: RawEntity[] = [];
  let inEntities = false;
  let current: RawEntity | null = null;
  for (let i = 0; i < all.length; i++) {
    const [code, value] = all[i];
    const v = value.trim();
    if (code === 2 && v === 'ENTITIES') inEntities = true;
    if (!inEntities) continue;
    if (code === 0) {
      if (v === 'ENDSEC') break;
      current = { type: v, codes: new Map() };
      entities.push(current);
    } else if (current) {
      pushCode(current, code, value);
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

  let polylineLayer: string | null = null;
  let polylinePoints: Array<[number, number]> = [];
  const flushPolyline = (closed: boolean) => {
    if (polylineLayer === null) return;
    for (let i = 0; i + 1 < polylinePoints.length; i++) {
      addSegment(polylineLayer, ...polylinePoints[i], ...polylinePoints[i + 1]);
    }
    if (closed && polylinePoints.length > 2) {
      addSegment(polylineLayer, ...polylinePoints[polylinePoints.length - 1], ...polylinePoints[0]);
    }
    polylineLayer = null;
    polylinePoints = [];
  };

  for (const e of entities) {
    const layer = str(e, 8, '0').trim();
    switch (e.type) {
      case 'LINE':
        flushPolyline(false);
        addSegment(layer, num(e, 10), num(e, 20), num(e, 11), num(e, 21));
        break;
      case 'LWPOLYLINE': {
        flushPolyline(false);
        const xs = (e.codes.get(10) ?? []).map((v) => parseFloat(v));
        const ys = (e.codes.get(20) ?? []).map((v) => parseFloat(v));
        const closed = (parseInt(str(e, 70, '0'), 10) & 1) === 1;
        const pts = xs.map((x, i) => [x, ys[i] ?? 0] as [number, number]);
        for (let i = 0; i + 1 < pts.length; i++) addSegment(layer, ...pts[i], ...pts[i + 1]);
        if (closed && pts.length > 2) addSegment(layer, ...pts[pts.length - 1], ...pts[0]);
        break;
      }
      case 'POLYLINE':
        flushPolyline(false);
        polylineLayer = layer;
        polylinePoints = [];
        break;
      case 'VERTEX':
        if (polylineLayer !== null) polylinePoints.push([num(e, 10), num(e, 20)]);
        break;
      case 'SEQEND':
        flushPolyline(false);
        break;
      case 'TEXT':
      case 'MTEXT': {
        flushPolyline(false);
        const raw = str(e, 1).replace(/\\P/g, ' ').replace(/\{[^}]*\}/g, '').trim();
        if (raw) labels.push({ text: raw, at: [f(num(e, 10)), f(num(e, 20))], layer });
        break;
      }
      default:
        break;
    }
  }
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

  return { walls, doors: doorSegs, windows: windowSegs, labels, unitFactorToFeet, unitSource, warnings };
}
