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
