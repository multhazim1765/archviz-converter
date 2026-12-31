import './style.css';
import { parseDxf, type ParsedDxf } from './dxf';
import { buildBuildingConfig, type FloorInput, type HouseConfig } from './house';
import { sampleDxf } from './sample';
import { Viewer, type ViewMode } from './viewer';
import { configToDxf, configToObj } from './export';
import { MATERIAL_THEMES, themeFromText } from './materials';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let parsed: ParsedDxf | null = null;
let floors: FloorInput[] = [];
let projectName = 'Generated Plan';
let lastConfig: HouseConfig | null = null;
const viewer = new Viewer($<HTMLCanvasElement>('view3d'));
const themeSelect = $<HTMLSelectElement>('materialTheme');
for (const theme of MATERIAL_THEMES) {
  const opt = document.createElement('option');
  opt.value = theme.id;
  opt.textContent = theme.name;
  themeSelect.appendChild(opt);
}
themeSelect.addEventListener('change', () => viewer.setMaterialTheme(themeSelect.value));
$<HTMLInputElement>('showFurniture').addEventListener('change', (e) =>
  viewer.setShowFurniture((e.target as HTMLInputElement).checked));
$<HTMLInputElement>('showGarden').addEventListener('change', (e) =>
  viewer.setShowGarden((e.target as HTMLInputElement).checked));

function drawPlan2d(p: ParsedDxf) {
  const canvas = $<HTMLCanvasElement>('plan2d');
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const all = [...p.walls, ...p.doors, ...p.windows];
  if (all.length === 0) return;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of all) for (const [x, y] of [s.start, s.end]) {
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  const pad = 24;
  const scale = Math.min((canvas.width - pad * 2) / (maxX - minX || 1), (canvas.height - pad * 2) / (maxY - minY || 1));
  const px = (x: number) => pad + (x - minX) * scale;
  const py = (y: number) => canvas.height - pad - (y - minY) * scale; // plan y is north-up
  const draw = (segs: typeof all, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const s of segs) {
      ctx.moveTo(px(s.start[0]), py(s.start[1]));
      ctx.lineTo(px(s.end[0]), py(s.end[1]));
    }
    ctx.stroke();
  };
  draw(p.walls, '#e8edf5', 3);
  draw(p.doors, '#f5b921', 4);
  draw(p.windows, '#5ec8e6', 4);
  ctx.fillStyle = '#93a4bd';
  ctx.font = '11px system-ui';
  for (const label of p.labels) ctx.fillText(label.text, px(label.at[0]) - 18, py(label.at[1]));
}

function showParsed(name: string) {
  if (!parsed) return;
  projectName = name;
  $('fileName').textContent = name;
  $('confirmSection').hidden = false;
  drawPlan2d(parsed);
  const xs = parsed.walls.flatMap((s) => [s.start[0], s.end[0]]);
  const ys = parsed.walls.flatMap((s) => [s.start[1], s.end[1]]);
  const w = Math.max(...xs) - Math.min(...xs);
  const d = Math.max(...ys) - Math.min(...ys);
  $('stats').innerHTML =
    `Plan size: <b>${w.toFixed(1)}′ × ${d.toFixed(1)}′</b><br>` +
    `Walls: ${parsed.walls.length} · Doors: ${parsed.doors.length} · Windows: ${parsed.windows.length}<br>` +
    `Units: ${parsed.unitSource === 'dxf-insunits' ? 'from DXF header' : 'assumed feet — confirm scale'}`;
  $('warnings').innerHTML = parsed.warnings.map((w) => `<li>${w}</li>`).join('');
}

function loadFloors(inputs: FloorInput[], name: string) {
  floors = inputs;
  parsed = inputs[0]?.parsed ?? null;
  showParsed(name);
  // Auto-update settings from the uploaded 2D itself.
  const detected: string[] = [];
  const metas = inputs.map((f) => f.parsed.meta);
  const materialText = metas.find((x) => x.materialText)?.materialText;
  const themeId = materialText ? themeFromText(materialText) : undefined;
  if (themeId) { themeSelect.value = themeId; viewer.setMaterialTheme(themeId); detected.push(`Material: ${materialText}`); }
  const height = metas.find((x) => x.wallHeightFt)?.wallHeightFt;
  if (height) { $<HTMLInputElement>('wallHeight').value = String(Math.round(height * 10) / 10); detected.push(`Wall height: ${height.toFixed(1)} ft`); }
  const roofMeta = metas.find((x) => x.roofType)?.roofType;
  const terraceFile = inputs.some((f) => /terrace/i.test(f.name) ||
    f.parsed.labels.some((l) => /terrace|stair|lift machine/i.test(l.text)) && /terrace/i.test(f.name));
  if (roofMeta) { $<HTMLSelectElement>('roofType').value = roofMeta; detected.push(`Roof: ${roofMeta}`); }
  else if (terraceFile) { $<HTMLSelectElement>('roofType').value = 'terrace'; detected.push('Roof: terrace (terrace floor detected)'); }
  const furn = inputs.reduce((n, f) => n + f.parsed.details.filter((d) => /FURN|BED|SOFA|TABLE|WARDROBE/i.test(d.layer)).length, 0);
  if (furn) detected.push(`Furniture lines: ${furn}`);
  const garden = inputs.reduce((n, f) => n + f.parsed.details.filter((d) => /GARDEN|LANDSCAPE|LAWN/i.test(d.layer)).length
    + f.parsed.circles.filter((c) => /TREE|GARDEN|PLANT/i.test(c.layer)).length, 0);
  if (garden) detected.push(`Garden elements: ${garden}`);
  $('autoDetected').textContent = detected.length ? `Auto-detected from 2D → ${detected.join(' · ')}` : '';
  if (inputs.length > 1) {
    $('stats').innerHTML += `<br>Floors: ${inputs.map((f) => f.name).join(' → ')}`;
  }
}

function loadText(text: string, name: string) {
  try {
    loadFloors([{ parsed: parseDxf(text), name }], name);
  } catch (err) {
    $('fileName').textContent = err instanceof Error ? err.message : String(err);
  }
}

$<HTMLInputElement>('file').addEventListener('change', async (e) => {
  const files = [...((e.target as HTMLInputElement).files ?? [])];
  if (files.length === 0) return;
  try {
    const inputs: FloorInput[] = [];
    for (const file of files) {
      if (/\.dwg$/i.test(file.name)) throw new Error('DWG received. Direct DWG reading is coming (ACadSharp); for now Save As DXF in AutoCAD and upload that.');
      inputs.push({ parsed: parseDxf(await file.text()), name: file.name.replace(/\.dxf$/i, '') });
    }
    loadFloors(inputs, files.length > 1 ? `${files.length} floors` : inputs[0].name);
  } catch (err) {
    $('fileName').textContent = err instanceof Error ? err.message : String(err);
  }
});

$('sample').addEventListener('click', () => loadText(sampleDxf(), 'Sample House 30x20'));

$('sampleBuilding').addEventListener('click', () => {
  const inputs = ['Ground Floor', 'Floor 1', 'Floor 2'].map((name) => ({ parsed: parseDxf(sampleDxf()), name }));
  $<HTMLSelectElement>('roofType').value = 'terrace';
  loadFloors(inputs, 'Sample Building — 3 floors + terrace');
});

$('generate').addEventListener('click', () => {
  if (!parsed) return;
  try {
    const { config, warnings } = buildBuildingConfig(floors, {
      projectName,
      scaleMultiplier: parseFloat($<HTMLInputElement>('scale').value) || 1,
      wallHeightFt: parseFloat($<HTMLInputElement>('wallHeight').value) || 10,
      wallThicknessFt: 0.75,
      terrace: $<HTMLSelectElement>('roofType').value === 'terrace',
      roofType: $<HTMLSelectElement>('roofType').value as 'flat' | 'terrace' | 'pitched',
    });
    config.materialTheme = themeSelect.value;
    lastConfig = config;
    viewer.setMaterialTheme(themeSelect.value);
    viewer.load(config);
    viewer.setFloor(null);
    const floorBar = $('floorBar');
    floorBar.innerHTML = '';
    const addFloorBtn = (label: string, levelId: string | null) => {
      const btn = document.createElement('button');
      btn.textContent = label;
      if (levelId === null) btn.classList.add('active');
      btn.addEventListener('click', () => {
        floorBar.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        viewer.setFloor(levelId);
        if (levelId !== null && levelId !== 'terrace') {
          document.querySelectorAll<HTMLButtonElement>('#toolbar .mode').forEach((b) =>
            b.classList.toggle('active', b.dataset.mode === 'dollhouse'));
          viewer.setMode('dollhouse');
        }
      });
      floorBar.appendChild(btn);
    };
    addFloorBtn('All floors', null);
    for (const level of config.levels) addFloorBtn(level.name, level.id);
    floorBar.hidden = config.levels.length < 2;
    $('empty').hidden = true;
    $('toolbar').hidden = false;
    $('exportSection').hidden = false;
    $('warnings').innerHTML = warnings.map((w) => `<li>${w}</li>`).join('');
  } catch (err) {
    $('warnings').innerHTML = `<li>${err instanceof Error ? err.message : String(err)}</li>`;
  }
});

document.querySelectorAll<HTMLButtonElement>('#toolbar .mode').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#toolbar .mode').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    viewer.setMode(btn.dataset.mode as ViewMode);
  });
});

const download = (blob: Blob, name: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
};
$('downloadObj').addEventListener('click', () => {
  if (lastConfig) download(new Blob([configToObj(lastConfig)], { type: 'text/plain' }), 'archviz-model.obj');
});
$('downloadDxf').addEventListener('click', () => {
  if (lastConfig) download(new Blob([configToDxf(lastConfig)], { type: 'application/dxf' }), 'archviz-plan.dxf');
});
$('downloadGlb').addEventListener('click', async () => {
  download(await viewer.exportGlb(), 'archviz-model.glb');
});

$('downloadJson').addEventListener('click', () => {
  if (!lastConfig) return;
  const blob = new Blob([JSON.stringify(lastConfig, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'house-config.json';
  a.click();
  URL.revokeObjectURL(a.href);
});
