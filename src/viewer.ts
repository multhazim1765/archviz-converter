import * as THREE from 'three';
import type { HouseConfig, OpeningConfig, WallConfig } from './house';

export type ViewMode = 'orbit' | 'dollhouse' | 'walk';

export class Viewer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private group = new THREE.Group();
  private roof: THREE.Object3D | null = null;
  private config: HouseConfig | null = null;
  private mode: ViewMode = 'orbit';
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
    if (this.roof) this.roof.visible = mode !== 'dollhouse';
    if (mode === 'walk' && this.config) {
      const spawn = this.config.rooms[0]?.spawnPoint;
      const w = this.config.site.buildingWidth;
      const d = this.config.site.buildingDepth;
      this.walkPos.set(spawn ? spawn[0] - w / 2 : 0, 5.5, spawn ? spawn[2] - d / 2 : 0);
      this.yaw = Math.PI;
      this.pitch = 0;
    }
  }

  load(config: HouseConfig) {
    this.config = config;
    this.group.clear();
    this.roof = null;
    const w = config.site.buildingWidth;
    const d = config.site.buildingDepth;
    const totalHeight = Math.max(...config.levels.map((l) => l.ceilingElevation), 10);
    this.center.set(0, totalHeight / 3, 0);
    this.radius = Math.max(w, d, totalHeight) * 1.7;

    const mat = (id: string) => {
      const def = config.materials.find((m) => m.id === id);
      return new THREE.MeshStandardMaterial({ color: def?.color ?? '#cccccc', roughness: def?.roughness ?? 0.9 });
    };

    // ground + floor
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(w + 60, d + 60),
      new THREE.MeshStandardMaterial({ color: '#7d9b5e', roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.51;
    ground.receiveShadow = true;
    this.group.add(ground);

    for (const slab of config.slabs) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, slab.thickness, d), mat(slab.topMaterial));
      mesh.position.set(0, slab.elevation - slab.thickness / 2, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      if (slab.id.endsWith('slab-roof')) this.roof = mesh;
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
    this.setMode(this.mode);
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
      this.group.add(mesh);
    };

    const sorted = [...openings].sort((a, b) => a.offset - b.offset);
    let cursor = 0;
    for (const o of sorted) {
      piece(cursor, o.offset, 0, wall.height);
      if (o.sillHeight > 0) piece(o.offset, o.offset + o.width, 0, o.sillHeight); // sill under window
      piece(o.offset, o.offset + o.width, o.sillHeight + o.height, wall.height); // lintel
      cursor = Math.max(cursor, o.offset + o.width);
      if (o.type === 'door') continue; // doors stay open for the walkthrough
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
      this.group.add(panel);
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
