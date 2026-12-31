import type { HouseConfig } from './house';

/** OBJ export: wall/slab/detail boxes (openings not cut in OBJ v1). */
export function configToObj(config: HouseConfig): string {
  const lines: string[] = ['# VMAKITEC ArchViz Converter', '# units: feet'];
  let vBase = 1;
  const box = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, angle: number, name: string) => {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const corners: Array<[number, number, number]> = [];
    for (const [lx, ly, lz] of [
      [-sx / 2, -sy / 2, -sz / 2], [sx / 2, -sy / 2, -sz / 2], [sx / 2, sy / 2, -sz / 2], [-sx / 2, sy / 2, -sz / 2],
      [-sx / 2, -sy / 2, sz / 2], [sx / 2, -sy / 2, sz / 2], [sx / 2, sy / 2, sz / 2], [-sx / 2, sy / 2, sz / 2],
    ] as const) {
      corners.push([cx + lx * cos - lz * sin, cy + ly, cz + lx * sin + lz * cos]);
    }
    lines.push(`o ${name}`);
    for (const [x, y, z] of corners) lines.push(`v ${x.toFixed(3)} ${y.toFixed(3)} ${z.toFixed(3)}`);
    const faces = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [0, 3, 7, 4], [1, 2, 6, 5]];
    for (const f of faces) lines.push(`f ${f.map((i) => vBase + i).join(' ')}`);
    vBase += 8;
  };
  for (const wall of config.walls) {
    const dx = wall.end[0] - wall.start[0];
    const dz = wall.end[1] - wall.start[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    box(
      (wall.start[0] + wall.end[0]) / 2, (wall.baseElevation ?? 0) + wall.height / 2,
      (wall.start[1] + wall.end[1]) / 2, len, wall.height, wall.thickness,
      Math.atan2(dz, dx), wall.id,
    );
  }
  for (const slab of config.slabs) {
    box(config.site.buildingWidth / 2, slab.elevation - slab.thickness / 2, config.site.buildingDepth / 2,
      config.site.buildingWidth, slab.thickness, config.site.buildingDepth, 0, slab.id);
  }
  for (const detail of config.details ?? []) {
    const dx = detail.end[0] - detail.start[0];
    const dz = detail.end[1] - detail.start[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    box((detail.start[0] + detail.end[0]) / 2, detail.baseElevation + detail.height / 2,
      (detail.start[1] + detail.end[1]) / 2, len, detail.height, detail.depth,
      Math.atan2(dz, dx), detail.id);
  }
  return lines.join('\n') + '\n';
}

/** DXF export: layered 2D plan (WALL/DOOR/WINDOW/TEXT) in feet. */
export function configToDxf(config: HouseConfig): string {
  const out: string[] = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '2', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES'];
  const line = (layer: string, x1: number, y1: number, x2: number, y2: number) => {
    out.push('0', 'LINE', '8', layer, '10', x1.toFixed(3), '20', y1.toFixed(3), '30', '0',
      '11', x2.toFixed(3), '21', y2.toFixed(3), '31', '0');
  };
  const wallsById = new Map(config.walls.map((w) => [w.id, w]));
  for (const wall of config.walls) line('WALL', wall.start[0], wall.start[1], wall.end[0], wall.end[1]);
  for (const opening of config.openings) {
    const wall = wallsById.get(opening.wallId);
    if (!wall) continue;
    const dx = wall.end[0] - wall.start[0];
    const dz = wall.end[1] - wall.start[1];
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;
    line(opening.type === 'door' ? 'DOOR' : 'WINDOW',
      wall.start[0] + ux * opening.offset, wall.start[1] + uz * opening.offset,
      wall.start[0] + ux * (opening.offset + opening.width), wall.start[1] + uz * (opening.offset + opening.width));
  }
  for (const room of config.rooms) {
    out.push('0', 'TEXT', '8', 'TEXT', '10', room.spawnPoint[0].toFixed(3), '20', room.spawnPoint[2].toFixed(3),
      '30', '0', '40', '1', '1', room.name);
  }
  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\n') + '\n';
}
