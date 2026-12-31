import { describe, expect, it } from 'vitest';
import { parseDxf } from '../src/dxf';
import { buildHouseConfig } from '../src/house';
import { sampleDxf } from '../src/sample';

describe('DXF parser', () => {
  it('parses the sample plan layers and units', () => {
    const parsed = parseDxf(sampleDxf());
    expect(parsed.unitSource).toBe('dxf-insunits');
    expect(parsed.unitFactorToFeet).toBe(1);
    expect(parsed.walls).toHaveLength(8);
    expect(parsed.doors).toHaveLength(5);
    expect(parsed.windows).toHaveLength(6);
    expect(parsed.labels.map((l) => l.text)).toContain('LIVING');
  });

  it('converts millimetre units to feet', () => {
    const dxf = sampleDxf().replace('70\n2', '70\n4'); // $INSUNITS 4 = mm
    const parsed = parseDxf(dxf);
    expect(parsed.unitFactorToFeet).toBeCloseTo(1 / 304.8);
  });

  it('rejects non-DXF input', () => {
    expect(() => parseDxf('hello world')).toThrow(/ASCII DXF/);
  });
});

describe('HouseConfig builder', () => {
  const { config, warnings } = buildHouseConfig(parseDxf(sampleDxf()), {
    projectName: 'Sample',
    scaleMultiplier: 1,
    wallHeightFt: 10,
    wallThicknessFt: 0.75,
  });

  it('produces exact plan bounds in feet', () => {
    expect(config.site.buildingWidth).toBe(30);
    expect(config.site.buildingDepth).toBe(20);
  });

  it('attaches every door and window to a wall', () => {
    expect(config.openings).toHaveLength(11);
    const wallIds = new Set(config.walls.map((w) => w.id));
    for (const o of config.openings) expect(wallIds.has(o.wallId)).toBe(true);
  });

  it('flags assumed opening heights instead of hiding them', () => {
    expect(warnings.some((w) => w.includes('assumed defaults'))).toBe(true);
  });
});

describe('real-world DXF variations', () => {
  it('parses LWPOLYLINE walls (closed rectangle)', () => {
    const dxf = [
      '0','SECTION','2','ENTITIES',
      '0','LWPOLYLINE','8','A-WALL','90','4','70','1',
      '10','0','20','0','10','10','20','0','10','10','20','8','10','0','20','8',
      '0','ENDSEC','0','EOF','',
    ].join('\n');
    const parsed = parseDxf(dxf);
    expect(parsed.walls).toHaveLength(4);
    expect(parsed.unitSource).toBe('assumed-feet');
    expect(parsed.warnings.some((w) => w.includes('assumed to be feet'))).toBe(true);
  });

  it('falls back to all lines when there is no WALL layer, with a warning', () => {
    const dxf = sampleDxf().replaceAll('WALL', 'PLAN');
    const parsed = parseDxf(dxf);
    expect(parsed.walls.length).toBeGreaterThan(0);
    expect(parsed.warnings.some((w) => w.includes('No WALL layer'))).toBe(true);
  });

  it('skips an opening that is not on any wall instead of inventing one', () => {
    const dxf = sampleDxf().replace('10\n13\n20\n0', '10\n13\n20\n100').replace('11\n16\n21\n0', '11\n16\n21\n100');
    const { config, warnings } = buildHouseConfig(parseDxf(dxf), {
      projectName: 'X', scaleMultiplier: 1, wallHeightFt: 10, wallThicknessFt: 0.75,
    });
    expect(config.openings.length).toBeLessThan(11);
    expect(warnings.some((w) => w.includes('not on any wall'))).toBe(true);
  });
});

describe('double-line wall plans (real CAD style)', () => {
  it('collapses thin wall rectangles to centrelines and reads A-OPEN as windows', () => {
    const dxf = [
      '0','SECTION','2','HEADER','9','$INSUNITS','70','4','0','ENDSEC',
      '0','SECTION','2','ENTITIES',
      // 6000x200mm wall rectangle on A-WALL
      '0','LWPOLYLINE','8','A-WALL','90','4','70','1',
      '10','0','20','0','10','6000','20','0','10','6000','20','200','10','0','20','200',
      // 1600x200mm opening rectangle on A-OPEN
      '0','LWPOLYLINE','8','A-OPEN','90','4','70','1',
      '10','2000','20','0','10','3600','20','0','10','3600','20','200','10','2000','20','200',
      '0','ENDSEC','0','EOF','',
    ].join('\n');
    const parsed = parseDxf(dxf);
    expect(parsed.walls).toHaveLength(1);
    expect(parsed.windows).toHaveLength(1);
    const wallLen = Math.hypot(parsed.walls[0].end[0] - parsed.walls[0].start[0], parsed.walls[0].end[1] - parsed.walls[0].start[1]);
    expect(wallLen).toBeCloseTo(6000 / 304.8, 5);
  });
});

describe('multi-floor buildings', () => {
  it('stacks floors with terrace parapet', async () => {
    const { buildBuildingConfig } = await import('../src/house');
    const parsed = parseDxf(sampleDxf());
    const { config } = buildBuildingConfig(
      [
        { parsed, name: 'GF' },
        { parsed, name: 'F1' },
        { parsed, name: 'F2' },
      ],
      { projectName: 'Tower', scaleMultiplier: 1, wallHeightFt: 10, wallThicknessFt: 0.75, terrace: true },
    );
    expect(config.levels.map((l) => l.id)).toEqual(['gf', 'f1', 'f2', 'terrace']);
    expect(config.walls.filter((w) => w.isParapet)).toHaveLength(4);
    expect(Math.max(...config.walls.map((w) => (w.baseElevation ?? 0) + w.height))).toBeCloseTo(31.5 + 3.5, 5);
    expect(config.openings).toHaveLength(33);
  });
});
