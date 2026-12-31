/**
 * Built-in sample plan (prototype data, invented for demo/testing):
 * a 30 ft x 20 ft single-floor house. Walls on WALL layer, openings on
 * DOOR / WINDOW layers, room names as TEXT — the conventions the parser
 * expects. Replace with a real client DXF to validate against reality.
 */

type Seg = [number, number, number, number];

const WALLS: Seg[] = [
  // outer rectangle 30 x 20
  [0, 0, 30, 0], [30, 0, 30, 20], [30, 20, 0, 20], [0, 20, 0, 0],
  // internal: bedroom block on the right
  [18, 0, 18, 20],
  [18, 12, 30, 12],
  // kitchen / bath split on the left
  [0, 12, 10, 12],
  [10, 12, 10, 20],
];

const DOORS: Seg[] = [
  [13, 0, 16, 0], // main door, south wall
  [18, 5, 18, 8], // living -> bedroom 1
  [18, 15, 18, 18], // living -> bedroom 2
  [4, 12, 7, 12], // living -> kitchen
  [10, 15, 10, 17.5], // kitchen -> bath
];

const WINDOWS: Seg[] = [
  [3, 0, 8, 0], // living south
  [0, 4, 0, 9], // living west
  [22, 0, 27, 0], // bedroom 1 south
  [30, 4, 30, 8], // bedroom 1 east
  [22, 20, 27, 20], // bedroom 2 north
  [3, 20, 7, 20], // kitchen north
];

const LABELS: Array<[string, number, number]> = [
  ['LIVING', 8, 6],
  ['KITCHEN', 5, 16],
  ['BATH', 14, 16],
  ['BEDROOM 1', 24, 6],
  ['BEDROOM 2', 24, 16],
];

function line(layer: string, [x1, y1, x2, y2]: Seg): string {
  return ['0', 'LINE', '8', layer, '10', String(x1), '20', String(y1), '30', '0', '11', String(x2), '21', String(y2), '31', '0'].join('\n');
}

function text(label: string, x: number, y: number): string {
  return ['0', 'TEXT', '8', 'TEXT', '10', String(x), '20', String(y), '30', '0', '40', '1', '1', label].join('\n');
}

export function sampleDxf(): string {
  return [
    '0', 'SECTION', '2', 'HEADER',
    '9', '$INSUNITS', '70', '2', // 2 = feet
    '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
    ...WALLS.map((s) => line('WALL', s)),
    ...DOORS.map((s) => line('DOOR', s)),
    ...WINDOWS.map((s) => line('WINDOW', s)),
    ...LABELS.map(([t, x, y]) => text(t, x, y)),
    '0', 'ENDSEC',
    '0', 'EOF',
    '',
  ].join('\n');
}
