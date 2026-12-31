import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { HouseConfig, OpeningConfig, WallConfig } from './house';
import { themeById, type MaterialTheme } from './materials';

export type ViewMode = 'orbit' | 'dollhouse' | 'walk';

export class Viewer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private group = new THREE.Group();
  private roof: THREE.Object3D | null = null;
  private config: HouseConfig | null = null;
  private mode: ViewMode = 'orbit';
  private floorFilter: string | null = null; // null = all floors
  private theme: MaterialTheme = themeById('premium-marble');
  private showFurniture = true;
  private showGarden = true;
  private clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1000);
  private raf = 0;
  private keys = new Set<string>();
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  // orbit state
  private theta = Math.PI / 4;
  private phi = Math.PI / 3.2;
  private radius = 60;
  private center = new THREE.Vector3();
  // walk state
  private walkPos = new THREE.Vector3(0, 5.5, 0);
  private yaw = 0;
  private pitch = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.localClippingEnabled = true;
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1000);
    this.scene.background = new THREE.Color('#87b5d9');
    this.scene.add(this.group);

    const sun = new THREE.DirectionalLight('#fff2dd', 2.6);
    sun.position.set(40, 60, 25);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -60; sun.shadow.camera.right = 60;
    sun.shadow.camera.top = 60; sun.shadow.camera.bottom = -60;
    this.scene.add(sun);
    this.scene.add(new THREE.HemisphereLight('#cfe6ff', '#8a7a5f', 1.15));
    this.scene.add(new THREE.AmbientLight('#ffffff', 0.45)); // interiors stay readable under the roof

    canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true; this.lastX = e.clientX; this.lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX; this.lastY = e.clientY;
      if (this.mode === 'walk') {
        this.yaw -= dx * 0.005;
        this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch - dy * 0.005));
      } else {
        this.theta -= dx * 0.008;
        this.phi = Math.max(0.12, Math.min(1.45, this.phi - dy * 0.008));
      }
    });
    const stop = () => { this.dragging = false; };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.mode !== 'walk') this.radius = Math.max(12, Math.min(160, this.radius * (e.deltaY > 0 ? 1.1 : 0.9)));
    }, { passive: false });
    window.addEventListener('keydown', (e) => this.keys.add(e.key.toLowerCase()));
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));

    this.resize();
    window.addEventListener('resize', () => this.resize());
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      this.update();
      this.renderer.render(this.scene, this.camera);
    };
    loop();
  }

  private resize() {
    const parent = this.canvas.parentElement;
    const w = parent?.clientWidth || 800;
    const h = parent?.clientHeight || 600;
    this.renderer.setSize(w, h, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setMode(mode: ViewMode) {
    this.mode = mode;
    this.applyVisibility();
    if (this.roof && this.mode === 'dollhouse') this.roof.visible = false;
    if (mode === 'walk' && this.config) {
      const spawn = this.config.rooms[0]?.spawnPoint;
      const w = this.config.site.buildingWidth;
      const d = this.config.site.buildingDepth;
      this.walkPos.set(spawn ? spawn[0] - w / 2 : 0, 5.5, spawn ? spawn[2] - d / 2 : 0);
      this.yaw = Math.PI;
      this.pitch = 0;
    }
  }

  /** Show one floor separately (null = whole building). */
  setFloor(levelId: string | null) {
    this.floorFilter = levelId;
    this.applyVisibility();
    if (levelId && this.config) {
      const level = this.config.levels.find((l) => l.id === levelId);
      if (level) {
        this.center.y = level.elevation + level.clearHeight / 3;
        this.radius = Math.max(this.config.site.buildingWidth, this.config.site.buildingDepth) * 1.35;
      }
    } else if (this.config) {
      const totalHeight = Math.max(...this.config.levels.map((l) => l.ceilingElevation), 10);
      this.center.y = totalHeight / 3;
      this.radius = Math.max(this.config.site.buildingWidth, this.config.site.buildingDepth, totalHeight) * 1.7;
    }
  }

  /** Export the current 3D model as GLB (for Blender/SketchUp/web). */
  async exportGlb(): Promise<Blob> {
    const exporter = new GLTFExporter();
    const result = await exporter.parseAsync(this.group, { binary: true });
    return new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' });
  }

  private applyVisibility() {
    for (const child of this.group.children) {
      const levelId = child.userData.levelId as string | undefined;
      if (!levelId) continue; // ground, trims stay
      child.visible = this.floorFilter === null ? true : levelId === this.floorFilter;
    }
    if (this.roof && this.mode === 'dollhouse') this.roof.visible = false;
    // Dollhouse cut: clip walls at half height so stairs/rooms inside are visible.
    if (this.config) {
      const level = this.floorFilter
        ? this.config.levels.find((l) => l.id === this.floorFilter)
        : undefined;
      const cutY = level
        ? level.elevation + Math.min(4.5, level.clearHeight * 0.55)
        : Math.max(...this.config.levels.map((l) => l.ceilingElevation)) - 5.5;
      this.clipPlane.constant = cutY;
    }
    const planes = this.mode === 'dollhouse' ? [this.clipPlane] : null;
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        (mesh.material as THREE.Material).clippingPlanes = mesh.userData.detail ? null : planes;
      }
    });
  }

  /** Switch material theme live (premium finishes or clay/no-material). */
  setMaterialTheme(id: string) {
    this.theme = themeById(id);
    if (this.config) { const c = this.config; this.load(c); }
  }
  setShowFurniture(show: boolean) { this.showFurniture = show; if (this.config) this.load(this.config); }
  setShowGarden(show: boolean) { this.showGarden = show; if (this.config) this.load(this.config); }

  load(config: HouseConfig) {
    this.config = config;
    this.group.clear();
    this.roof = null;
    const w = config.site.buildingWidth;
    const d = config.site.buildingDepth;
    const totalHeight = Math.max(...config.levels.map((l) => l.ceilingElevation), 10);
    this.center.set(0, totalHeight / 3, 0);
    this.radius = Math.max(w, d, totalHeight) * 1.7;

    const textureCache = new Map<string, THREE.Texture>();
    const makeTexture = (kind: string, base: string): THREE.Texture | undefined => {
      if (textureCache.has(kind)) return textureCache.get(kind);
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, 256, 256);
      if (kind === 'tile') {
        ctx.strokeStyle = 'rgba(90,75,55,0.55)';
        ctx.lineWidth = 3;
        for (let i = 0; i <= 4; i++) {
          ctx.beginPath(); ctx.moveTo(i * 64, 0); ctx.lineTo(i * 64, 256); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, i * 64); ctx.lineTo(256, i * 64); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(0, 0, 128, 128); ctx.fillRect(128, 128, 128, 128);
      } else if (kind === 'stone') {
        ctx.fillStyle = 'rgba(0,0,0,0.07)';
        for (let i = 0; i < 500; i++) ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
        ctx.strokeStyle = 'rgba(60,58,52,0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, 254, 254);
      } else if (kind === 'marble') {
        ctx.strokeStyle = 'rgba(120,110,95,0.5)';
        for (let i = 0; i < 14; i++) {
          ctx.lineWidth = 1 + Math.random() * 2;
          ctx.beginPath();
          let x = Math.random() * 256; let y = 0;
          ctx.moveTo(x, y);
          while (y < 256) { x += (Math.random() - 0.5) * 40; y += 24; ctx.lineTo(x, y); }
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(90,80,65,0.4)'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, 254, 254);
      } else if (kind === 'wood') {
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = `rgba(0,0,0,${0.05 + i * 0.03})`;
          ctx.fillRect(0, i * 64, 256, 64);
          ctx.strokeStyle = 'rgba(60,35,15,0.6)'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(0, i * 64); ctx.lineTo(256, i * 64); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,230,200,0.15)'; ctx.lineWidth = 1;
          for (let j = 0; j < 6; j++) { const y = i * 64 + 8 + j * 10; ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(80, y + 3, 170, y - 3, 256, y); ctx.stroke(); }
        }
      } else if (kind === 'plaster') {
        ctx.fillStyle = 'rgba(0,0,0,0.03)';
        for (let i = 0; i < 300; i++) ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
      } else {
        return undefined;
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(6, 6);
      tex.colorSpace = THREE.SRGBColorSpace;
      textureCache.set(kind, tex);
      return tex;
    };
    const theme = this.theme;
    const mat = (id: string) => {
      const color = id === 'wall-exterior' ? theme.wallExterior
        : id === 'wall-interior' ? theme.wallInterior
        : id === 'floor' ? theme.floor : theme.slab;
      const texKind = id === 'floor' ? theme.floorTexture
        : id.startsWith('wall') ? theme.wallTexture : 'stone';
      return new THREE.MeshStandardMaterial({
        color, roughness: theme.roughness,
        map: theme.clay ? undefined : makeTexture(texKind, color),
      });
    };

    // ground + floor
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(w + 60, d + 60),
      new THREE.MeshStandardMaterial({ color: theme.clay ? '#d8d8d8' : '#7d9b5e', roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.51;
    ground.receiveShadow = true;
    this.group.add(ground);

    // Footprint test: ray-cast parity against this level's walls so
    // L-shaped plans / open terraces do not get a full rectangle slab.
    const insideFootprint = (levelId: string, x: number, z: number): boolean => {
      let crossings = 0;
      for (const wall of config.walls) {
        if (wall.levelId !== levelId || !wall.isExterior) continue;
        const [x1, z1] = wall.start;
        const [x2, z2] = wall.end;
        if (Math.abs(z2 - z1) < 0.01) continue;
        if ((z1 > z) === (z2 > z)) continue;
        const xi = x1 + ((z - z1) / (z2 - z1)) * (x2 - x1);
        if (xi > x) crossings++;
      }
      return crossings % 2 === 1;
    };
    for (const slab of config.slabs) {
      const levelWalls = config.walls.filter((x) => x.levelId === slab.levelId);
      const cellSize = 1.5;
      const tiles: Array<[number, number]> = [];
      for (let gx = cellSize / 2; gx < w; gx += cellSize) {
        for (let gz = cellSize / 2; gz < d; gz += cellSize) {
          const nearWall = levelWalls.some((wall) => {
            const dx = wall.end[0] - wall.start[0];
            const dz = wall.end[1] - wall.start[1];
            const len2 = dx * dx + dz * dz || 1;
            const tt = Math.max(0, Math.min(1, ((gx - wall.start[0]) * dx + (gz - wall.start[1]) * dz) / len2));
            return Math.hypot(gx - (wall.start[0] + tt * dx), gz - (wall.start[1] + tt * dz)) < 1.4;
          });
          if (nearWall || insideFootprint(slab.levelId, gx, gz)) tiles.push([gx, gz]);
        }
      }
      const useTiles = tiles.length > 0 && tiles.length < (w / cellSize) * (d / cellSize) * 0.92;
      let mesh: THREE.Object3D;
      if (useTiles) {
        const inst = new THREE.InstancedMesh(
          new THREE.BoxGeometry(cellSize + 0.02, slab.thickness, cellSize + 0.02),
          mat(slab.topMaterial), tiles.length,
        );
        const m4 = new THREE.Matrix4();
        tiles.forEach(([gx, gz], i) => {
          m4.makeTranslation(gx - w / 2, slab.elevation - slab.thickness / 2, gz - d / 2);
          inst.setMatrixAt(i, m4);
        });
        inst.castShadow = true;
        inst.receiveShadow = true;
        mesh = inst;
      } else {
        const box = new THREE.Mesh(new THREE.BoxGeometry(w, slab.thickness, d), mat(slab.topMaterial));
        box.position.set(0, slab.elevation - slab.thickness / 2, 0);
        box.castShadow = true;
        box.receiveShadow = true;
        mesh = box;
      }
      mesh.userData.levelId = slab.id.endsWith('slab-roof') ? 'roof' : slab.levelId;
      this.group.add(mesh);
      if (slab.id.endsWith('slab-roof')) this.roof = mesh;
      // Clear joint: dark fascia band around each slab edge (rectangular slabs).
      if (useTiles) continue;
      const fascia = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.24, 0.22, d + 0.24),
        new THREE.MeshStandardMaterial({ color: theme.trim, roughness: 0.85 }),
      );
      fascia.position.set(0, slab.elevation - slab.thickness + 0.11, 0);
      fascia.userData.levelId = mesh.userData.levelId;
      this.group.add(fascia);
    }

    const openingsByWall = new Map<string, OpeningConfig[]>();
    for (const o of config.openings) {
      const arr = openingsByWall.get(o.wallId) ?? [];
      arr.push(o);
      openingsByWall.set(o.wallId, arr);
    }

    for (const wall of config.walls) {
      this.buildWall(wall, openingsByWall.get(wall.id) ?? [], w, d, mat);
    }
    // Minute details: stair steps, fixtures, railings, columns.
    const detailMats: Record<string, THREE.Material> = {
      'stair-step': new THREE.MeshStandardMaterial({ color: theme.clay ? '#c9c9c9' : '#6f675a', roughness: 0.9 }),
      fixture: new THREE.MeshStandardMaterial({ color: theme.clay ? '#d4d4d4' : '#cbbfa8', roughness: 0.8 }),
      railing: new THREE.MeshStandardMaterial({ color: theme.clay ? '#bcbcbc' : '#4a4a4a', roughness: 0.5, metalness: theme.clay ? 0 : 0.6 }),
      column: mat('wall-exterior'),
      furniture: new THREE.MeshStandardMaterial({ color: theme.furniture, roughness: 0.7 }),
      garden: new THREE.MeshStandardMaterial({ color: theme.clay ? '#d0d0d0' : '#5e8f4a', roughness: 1 }),
      tree: new THREE.MeshStandardMaterial({ color: theme.clay ? '#c6c6c6' : '#3f7a34', roughness: 1 }),
      pool: new THREE.MeshStandardMaterial({ color: theme.clay ? '#cfcfcf' : '#2e9fd8', roughness: 0.15, transparent: true, opacity: 0.85 }),
    };
    for (const detail of config.details ?? []) {
      if (detail.kind === 'furniture' && !this.showFurniture) continue;
      if ((detail.kind === 'garden' || detail.kind === 'tree') && !this.showGarden) continue;
      const dx = detail.end[0] - detail.start[0];
      const dz = detail.end[1] - detail.start[1];
      const len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(len, detail.height, detail.depth),
        detailMats[detail.kind],
      );
      mesh.position.set(
        (detail.start[0] + detail.end[0]) / 2 - w / 2,
        detail.baseElevation + detail.height / 2,
        (detail.start[1] + detail.end[1]) / 2 - d / 2,
      );
      mesh.rotation.y = -Math.atan2(dz, dx);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.levelId = detail.levelId;
      mesh.userData.detail = true;
      this.group.add(mesh);
      if (detail.kind === 'tree') {
        const trunk = mesh;
        trunk.scale.set(0.18, 0.45, 0.18);
        trunk.position.y = detail.baseElevation + detail.height * 0.22;
        const canopy = new THREE.Mesh(
          new THREE.SphereGeometry(Math.max(1.6, detail.depth * 0.9), 14, 10),
          detailMats.tree,
        );
        canopy.position.set(mesh.position.x, detail.baseElevation + detail.height * 0.78, mesh.position.z);
        canopy.castShadow = true;
        canopy.userData.levelId = detail.levelId;
        canopy.userData.detail = true;
        this.group.add(canopy);
      }
      if (detail.kind === 'stair-step') {
        // Step nosing edge so each tread reads clearly.
        const nosing = new THREE.Mesh(
          new THREE.BoxGeometry(len, 0.09, 0.14),
          new THREE.MeshStandardMaterial({ color: '#5d564a', roughness: 0.85 }),
        );
        nosing.position.copy(mesh.position);
        nosing.position.y = detail.baseElevation + detail.height - 0.045;
        nosing.rotation.y = mesh.rotation.y;
        nosing.translateZ(detail.depth / 2 - 0.07);
        nosing.userData.levelId = detail.levelId;
        this.group.add(nosing);
      }
    }
    if (config.roofType === 'pitched') {
      const topY = Math.max(...config.levels.map((l) => l.ceilingElevation)) + 0.5;
      const ridgeH = Math.min(w, d) * 0.3;
      const over = 1.2;
      const hw = w / 2 + over;
      const hd = d / 2 + over;
      const verts = new Float32Array([
        -hw, topY, -hd, hw, topY, -hd, hw, topY + ridgeH, 0,
        -hw, topY, -hd, hw, topY + ridgeH, 0, -hw, topY + ridgeH, 0,
        hw, topY, hd, -hw, topY, hd, -hw, topY + ridgeH, 0,
        hw, topY, hd, -hw, topY + ridgeH, 0, hw, topY + ridgeH, 0,
        -hw, topY, hd, -hw, topY, -hd, -hw, topY + ridgeH, 0,
        hw, topY, -hd, hw, topY, hd, hw, topY + ridgeH, 0,
      ]);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      geo.computeVertexNormals();
      const roofMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        color: theme.roof, roughness: 0.9, side: THREE.DoubleSide,
      }));
      roofMesh.castShadow = true;
      roofMesh.userData.levelId = 'roof';
      this.group.add(roofMesh);
      this.roof = roofMesh;
    }
    // Clear joints: vertical corner trims so wall junctions read cleanly.
    const totalH = Math.max(...config.levels.map((l) => l.ceilingElevation), 10);
    const trimMat = new THREE.MeshStandardMaterial({ color: theme.trim, roughness: 0.8 });
    for (const [cx, cz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]] as const) {
      const px = cx + w / 2;
      const pz = cz + d / 2;
      const hasWall = config.walls.some((wall) =>
        Math.hypot(wall.start[0] - px, wall.start[1] - pz) < 1.5 ||
        Math.hypot(wall.end[0] - px, wall.end[1] - pz) < 1.5);
      if (!hasWall) continue;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.32, totalH, 0.32), trimMat);
      trim.position.set(cx, totalH / 2, cz);
      trim.castShadow = true;
      trim.userData.levelId = 'trim';
      this.group.add(trim);
    }
    this.setMode(this.mode);
    this.applyVisibility();
  }

  private buildWall(
    wall: WallConfig,
    openings: OpeningConfig[],
    plotW: number,
    plotD: number,
    mat: (id: string) => THREE.MeshStandardMaterial,
  ) {
    const dx = wall.end[0] - wall.start[0];
    const dz = wall.end[1] - wall.start[1];
    const len = Math.hypot(dx, dz);
    if (len === 0) return;
    const ux = dx / len;
    const uz = dz / len;
    const angle = -Math.atan2(dz, dx);
    const material = mat(wall.isExterior ? wall.exteriorMaterial : wall.interiorMaterial);
    const baseY = wall.baseElevation ?? 0;

    const piece = (from: number, to: number, yBottom: number, yTop: number) => {
      const segLen = to - from;
      const height = yTop - yBottom;
      if (segLen <= 0.01 || height <= 0.01) return;
      const mid = (from + to) / 2;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(segLen, height, wall.thickness), material);
      mesh.position.set(
        wall.start[0] + ux * mid - plotW / 2,
        baseY + yBottom + height / 2,
        wall.start[1] + uz * mid - plotD / 2,
      );
      mesh.rotation.y = angle;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.levelId = wall.levelId;
      this.group.add(mesh);
    };

    const sorted = [...openings].sort((a, b) => a.offset - b.offset);
    let cursor = 0;
    for (const o of sorted) {
      piece(cursor, o.offset, 0, wall.height);
      if (o.sillHeight > 0) piece(o.offset, o.offset + o.width, 0, o.sillHeight); // sill under window
      piece(o.offset, o.offset + o.width, o.sillHeight + o.height, wall.height); // lintel
      cursor = Math.max(cursor, o.offset + o.width);
      if (o.type === 'door') {
        // Door leaf, shown open at an angle, hinged at the opening start.
        const leaf = new THREE.Mesh(
          new THREE.BoxGeometry(o.width, o.height, 0.12),
          new THREE.MeshStandardMaterial({ color: this.theme.door, roughness: 0.65 }),
        );
        const hingeX = wall.start[0] + ux * o.offset - plotW / 2;
        const hingeZ = wall.start[1] + uz * o.offset - plotD / 2;
        const openAngle = angle + 1.15;
        leaf.position.set(
          hingeX + Math.cos(-openAngle) * (o.width / 2),
          baseY + o.height / 2,
          hingeZ - Math.sin(-openAngle) * (o.width / 2),
        );
        leaf.rotation.y = openAngle;
        leaf.castShadow = true;
        leaf.userData.levelId = wall.levelId;
        this.group.add(leaf);
        continue;
      }
      const mid = o.offset + o.width / 2;
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(o.width, o.height, 0.08),
        new THREE.MeshStandardMaterial({
          color: o.type === 'window' ? '#9fd4e8' : '#8a5a33',
          roughness: 0.3,
          transparent: o.type === 'window',
          opacity: o.type === 'window' ? 0.45 : 1,
        }),
      );
      panel.position.set(
        wall.start[0] + ux * mid - plotW / 2,
        baseY + o.sillHeight + o.height / 2,
        wall.start[1] + uz * mid - plotD / 2,
      );
      panel.rotation.y = angle;
      panel.userData.levelId = wall.levelId;
      this.group.add(panel);
      // Window sill joint under the glass.
      const sill = new THREE.Mesh(
        new THREE.BoxGeometry(o.width + 0.24, 0.16, wall.thickness + 0.24),
        new THREE.MeshStandardMaterial({ color: '#5a5346', roughness: 0.8 }),
      );
      sill.position.set(panel.position.x, baseY + o.sillHeight - 0.08, panel.position.z);
      sill.rotation.y = angle;
      sill.userData.levelId = wall.levelId;
      this.group.add(sill);
      // Window mullion bars.
      const bars = Math.max(1, Math.floor(o.width / 1.6));
      for (let i = 1; i <= bars; i++) {
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(0.09, o.height, 0.12),
          new THREE.MeshStandardMaterial({ color: '#3d3830', roughness: 0.6 }),
        );
        const along = o.offset + (o.width * i) / (bars + 1);
        bar.position.set(
          wall.start[0] + ux * along - plotW / 2,
          baseY + o.sillHeight + o.height / 2,
          wall.start[1] + uz * along - plotD / 2,
        );
        bar.rotation.y = angle;
        bar.userData.levelId = wall.levelId;
        this.group.add(bar);
      }
    }
    piece(cursor, len, 0, wall.height);
  }

  private update() {
    if (this.mode === 'walk') {
      const speed = 0.22;
      const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      const move = new THREE.Vector3();
      if (this.keys.has('w') || this.keys.has('arrowup')) move.add(fwd);
      if (this.keys.has('s') || this.keys.has('arrowdown')) move.sub(fwd);
      if (this.keys.has('d') || this.keys.has('arrowright')) move.add(right);
      if (this.keys.has('a') || this.keys.has('arrowleft')) move.sub(right);
      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(speed);
        const next = this.walkPos.clone().add(move);
        if (!this.collides(next)) this.walkPos.copy(next);
      }
      this.camera.position.copy(this.walkPos);
      const look = new THREE.Vector3(
        this.walkPos.x - Math.sin(this.yaw) * Math.cos(this.pitch),
        this.walkPos.y + Math.sin(this.pitch),
        this.walkPos.z - Math.cos(this.yaw) * Math.cos(this.pitch),
      );
      this.camera.lookAt(look);
    } else {
      const x = this.center.x + this.radius * Math.sin(this.phi) * Math.sin(this.theta);
      const y = this.center.y + this.radius * Math.cos(this.phi);
      const z = this.center.z + this.radius * Math.sin(this.phi) * Math.cos(this.theta);
      this.camera.position.set(x, y, z);
      this.camera.lookAt(this.center);
    }
  }

  private collides(pos: THREE.Vector3): boolean {
    if (!this.config) return false;
    const w = this.config.site.buildingWidth;
    const d = this.config.site.buildingDepth;
    const px = pos.x + w / 2;
    const pz = pos.z + d / 2;
    for (const wall of this.config.walls) {
      const dx = wall.end[0] - wall.start[0];
      const dz = wall.end[1] - wall.start[1];
      const len2 = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((px - wall.start[0]) * dx + (pz - wall.start[1]) * dz) / len2));
      const cx = wall.start[0] + t * dx;
      const cz = wall.start[1] + t * dz;
      if (Math.hypot(px - cx, pz - cz) > wall.thickness / 2 + 0.7) continue;
      // allow passing through door openings
      const along = t * Math.sqrt(len2);
      const inDoor = this.config.openings.some(
        (o) => o.wallId === wall.id && o.type === 'door' && along >= o.offset && along <= o.offset + o.width,
      );
      if (!inDoor) return true;
    }
    return false;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.renderer.dispose();
  }
}
