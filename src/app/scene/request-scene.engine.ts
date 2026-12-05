import type * as ThreeNS from 'three';

type Three = typeof ThreeNS;

/** Everything the scene needs from the active theme (read from the --scene-* tokens). */
export interface SceneStyle {
  readonly line: string;
  readonly dust: string;
  readonly accent: string;
  readonly glow: string;
  readonly fog: string;
  readonly lineOpacity: number;
  readonly dustOpacity: number;
  readonly glowOpacity: number;
  /** Additive light on dark backgrounds, normal blending on light ones. */
  readonly additive: boolean;
}

interface Live {
  line: ThreeNS.Color;
  dust: ThreeNS.Color;
  accent: ThreeNS.Color;
  glow: ThreeNS.Color;
  fog: ThreeNS.Color;
  lineOpacity: number;
  dustOpacity: number;
  glowOpacity: number;
}

const RADIUS = 4;
const RING_COUNT = 110;
const RING_SEGMENTS = 56;
const RAILS = 14;
/** Stations along the path (0..1): client, API, services, database. */
const GATES = [0.1, 0.34, 0.6, 0.84];

/**
 * The "request": a glowing particle travelling through a wireframe tunnel
 * (client → API → services → database). Plain Three.js, no Angular inside.
 */
export class RequestSceneEngine {
  private readonly renderer: ThreeNS.WebGLRenderer;
  private readonly scene: ThreeNS.Scene;
  private readonly camera: ThreeNS.PerspectiveCamera;
  private readonly curve: ThreeNS.CatmullRomCurve3;

  private tunnelMat!: ThreeNS.LineBasicMaterial;
  /** Soft light sprites (particle + gate halos); k scales the theme glow opacity. */
  private readonly glows: { mat: ThreeNS.SpriteMaterial; k: number }[] = [];
  private cur!: Live;
  private tgt!: Live;
  private readonly accentMats: (ThreeNS.LineBasicMaterial | ThreeNS.MeshBasicMaterial | ThreeNS.PointsMaterial)[] = [];
  private readonly dustMat: ThreeNS.PointsMaterial;
  private readonly disposables: { dispose(): void }[] = [];

  private readonly particle: ThreeNS.Mesh;
  private readonly trail: ThreeNS.Points;
  private readonly trailPositions: Float32Array;

  private dot?: ThreeNS.CanvasTexture;
  private target = 0;
  private current = 0;
  private pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  private raf = 0;
  private last = 0;
  private running = false;

  constructor(
    private readonly THREE: Three,
    private readonly canvas: HTMLCanvasElement,
    colors: SceneStyle,
  ) {
    const T = THREE;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new T.Scene();
    this.scene.fog = new T.Fog(colors.fog, 6, 48);
    this.camera = new T.PerspectiveCamera(62, 1, 0.1, 120);

    this.curve = new T.CatmullRomCurve3(
      [
        [0, 0, 0], [3, 1.5, -30], [-4, -1, -62], [5, 2.5, -96],
        [-3, 0, -130], [4, -2, -164], [-2, 1, -200], [0, 0, -236],
      ].map(([x, y, z]) => new T.Vector3(x, y, z)),
      false,
      'catmullrom',
      0.5,
    );

    this.tgt = this.toLive(colors);
    this.cur = this.toLive(colors);
    this.buildTunnel(colors);
    this.buildGates(colors);
    this.dustMat = this.buildDust(colors);
    ({ mesh: this.particle } = this.buildParticle(colors));
    ({ points: this.trail, positions: this.trailPositions } = this.buildTrail(colors));
    this.buildGlows(colors);
    this.setColors(colors);
    this.cur = this.toLive(colors);
  }

  // ---- public API
  setProgress(p: number): void {
    this.target = Math.min(1, Math.max(0, p));
  }

  setPointer(nx: number, ny: number): void {
    this.pointer.x = nx;
    this.pointer.y = ny;
  }

  /** Sets the target look; the scene eases toward it over a moment, so theme changes fade. */
  setColors(c: SceneStyle): void {
    this.tgt = this.toLive(c);
    const blending = c.additive ? this.THREE.AdditiveBlending : this.THREE.NormalBlending;
    for (const g of this.glows) {
      if (g.mat.blending !== blending) {
        g.mat.blending = blending;
        g.mat.needsUpdate = true;
      }
    }
  }

  private toLive(c: SceneStyle): Live {
    const T = this.THREE;
    return {
      line: new T.Color(c.line),
      dust: new T.Color(c.dust),
      accent: new T.Color(c.accent),
      glow: new T.Color(c.glow),
      fog: new T.Color(c.fog),
      lineOpacity: c.lineOpacity,
      dustOpacity: c.dustOpacity,
      glowOpacity: c.glowOpacity,
    };
  }

  /** Eases the live look toward the target and applies it to every material. */
  private blend(dt: number): void {
    const k = 1 - Math.exp(-dt * 5);
    const { cur, tgt } = this;
    cur.line.lerp(tgt.line, k);
    cur.dust.lerp(tgt.dust, k);
    cur.accent.lerp(tgt.accent, k);
    cur.glow.lerp(tgt.glow, k);
    cur.fog.lerp(tgt.fog, k);
    cur.lineOpacity += (tgt.lineOpacity - cur.lineOpacity) * k;
    cur.dustOpacity += (tgt.dustOpacity - cur.dustOpacity) * k;
    cur.glowOpacity += (tgt.glowOpacity - cur.glowOpacity) * k;

    this.tunnelMat.color.copy(cur.line);
    this.tunnelMat.opacity = cur.lineOpacity;
    this.accentMats.forEach((m) => m.color.copy(cur.accent));
    this.dustMat.color.copy(cur.dust);
    this.dustMat.opacity = cur.dustOpacity;
    (this.scene.fog as ThreeNS.Fog).color.copy(cur.fog);
    for (const g of this.glows) {
      g.mat.color.copy(cur.glow);
      g.mat.opacity = cur.glowOpacity * g.k;
    }
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      this.frame(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  dispose(): void {
    this.stop();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
  }

  // ---- frame
  private frame(now: number): void {
    const dt = Math.min(Math.max((now - this.last) / 1000, 0), 0.1); // rAF time can precede performance.now() on the first frame
    this.last = now;

    // Frame-rate independent damping toward the scroll target.
    this.current += (this.target - this.current) * (1 - Math.exp(-dt * 5));
    this.pointer.sx += (this.pointer.x - this.pointer.sx) * (1 - Math.exp(-dt * 4));
    this.pointer.sy += (this.pointer.y - this.pointer.sy) * (1 - Math.exp(-dt * 4));

    const tCam = this.current * 0.93;
    const tPart = Math.min(0.995, tCam + 0.05);

    const pos = this.curve.getPointAt(tCam);
    const ahead = this.curve.getPointAt(Math.min(1, tCam + 0.03));
    this.camera.position.copy(pos);
    this.camera.lookAt(ahead);
    // Subtle parallax relative to the camera's own axes.
    this.camera.translateX(this.pointer.sx * 0.5);
    this.camera.translateY(-this.pointer.sy * 0.35);

    const p = this.curve.getPointAt(tPart);
    const bob = Math.sin(now / 600) * 0.06;
    this.particle.position.set(p.x, p.y + bob, p.z);
    this.particle.scale.setScalar(1 + Math.sin(now / 350) * 0.12);

    // Trail: samples of the path behind the particle.
    for (let i = 0; i < this.trailPositions.length / 3; i++) {
      const q = this.curve.getPointAt(Math.max(0, tPart - i * 0.0007));
      this.trailPositions.set([q.x, q.y, q.z], i * 3);
    }
    this.trail.geometry.attributes['position'].needsUpdate = true;

    this.blend(dt);
    this.renderer.render(this.scene, this.camera);
  }

  // ---- builders
  /** Soft round sprite so points are circles, not squares. */
  private roundTexture(): ThreeNS.CanvasTexture {
    if (this.dot) return this.dot;
    const size = 64;
    const cv = document.createElement("canvas");
    cv.width = cv.height = size;
    const ctx = cv.getContext("2d")!;
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.45, "rgba(255,255,255,0.9)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    this.dot = new this.THREE.CanvasTexture(cv);
    this.disposables.push(this.dot);
    return this.dot;
  }

  private buildTunnel(c: SceneStyle): void {
    const T = this.THREE;
    const frames = this.curve.computeFrenetFrames(RING_COUNT, false);
    const rings: ThreeNS.Vector3[][] = [];

    for (let i = 0; i <= RING_COUNT; i++) {
      const u = i / RING_COUNT;
      const centre = this.curve.getPointAt(u);
      const n = frames.normals[i];
      const b = frames.binormals[i];
      const r = RADIUS + Math.sin(u * 14) * 0.5;
      const ring: ThreeNS.Vector3[] = [];
      for (let k = 0; k < RING_SEGMENTS; k++) {
        const a = (k / RING_SEGMENTS) * Math.PI * 2;
        ring.push(centre.clone().addScaledVector(n, Math.cos(a) * r).addScaledVector(b, Math.sin(a) * r));
      }
      rings.push(ring);
    }

    const pts: ThreeNS.Vector3[] = [];
    for (let i = 0; i <= RING_COUNT; i++) {
      for (let k = 0; k < RING_SEGMENTS; k++) pts.push(rings[i][k], rings[i][(k + 1) % RING_SEGMENTS]);
    }
    const step = RING_SEGMENTS / RAILS;
    for (let i = 0; i < RING_COUNT; i++) {
      for (let k = 0; k < RING_SEGMENTS; k += step) pts.push(rings[i][k], rings[i + 1][k]);
    }

    const geo = new T.BufferGeometry().setFromPoints(pts);
    const mat = new T.LineBasicMaterial({ color: c.line, transparent: true, opacity: c.lineOpacity });
    this.tunnelMat = mat;
    this.disposables.push(geo, mat);
    this.scene.add(new T.LineSegments(geo, mat));
  }

  /** Bright rings marking each stop of the request. */
  private buildGates(c: SceneStyle): void {
    const T = this.THREE;
    for (const u of GATES) {
      const centre = this.curve.getPointAt(u);
      const tangent = this.curve.getTangentAt(u);
      const geo = new T.TorusGeometry(RADIUS + 0.35, 0.035, 8, 96);
      const mat = new T.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0.9 });
      this.accentMats.push(mat);
      this.disposables.push(geo, mat);
      const ring = new T.Mesh(geo, mat);
      ring.position.copy(centre);
      ring.lookAt(centre.clone().add(tangent));
      this.scene.add(ring);
    }
  }

  private buildDust(c: SceneStyle): ThreeNS.PointsMaterial {
    const T = this.THREE;
    const count = 900;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const centre = this.curve.getPointAt(Math.random());
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * (RADIUS - 0.4);
      arr.set([centre.x + Math.cos(a) * r, centre.y + Math.sin(a) * r, centre.z + (Math.random() - 0.5) * 2], i * 3);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(arr, 3));
    const mat = new T.PointsMaterial({ color: c.dust, size: 0.09, map: this.roundTexture(), alphaTest: 0.02, depthWrite: false, transparent: true, opacity: c.dustOpacity, sizeAttenuation: true });
    this.disposables.push(geo, mat);
    this.scene.add(new T.Points(geo, mat));
    return mat;
  }

  private buildParticle(c: SceneStyle): { mesh: ThreeNS.Mesh } {
    const T = this.THREE;
    const geo = new T.SphereGeometry(0.22, 24, 24);
    const mat = new T.MeshBasicMaterial({ color: c.accent });
    this.accentMats.push(mat);
    this.disposables.push(geo, mat);
    const mesh = new T.Mesh(geo, mat);
    this.scene.add(mesh);
    return { mesh };
  }

  private buildTrail(c: SceneStyle): { points: ThreeNS.Points; positions: Float32Array } {
    const T = this.THREE;
    const n = 36;
    const positions = new Float32Array(n * 3);
    const sizes = new Float32Array(n);
    for (let i = 0; i < n; i++) sizes[i] = 1 - i / n;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(positions, 3));
    const mat = new T.PointsMaterial({ color: c.accent, size: 0.28, map: this.roundTexture(), alphaTest: 0.02, depthWrite: false, transparent: true, opacity: 0.6, sizeAttenuation: true });
    this.accentMats.push(mat);
    this.disposables.push(geo, mat);
    const points = new T.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    return { points, positions };
  }

  /** Subtle blue light: a halo around the particle and one around each gate. */
  private buildGlows(c: SceneStyle): void {
    const T = this.THREE;
    const make = (scale: number, k: number): ThreeNS.Sprite => {
      const mat = new T.SpriteMaterial({ map: this.roundTexture(), color: c.glow, transparent: true, opacity: c.glowOpacity * k, depthWrite: false, fog: false });
      this.glows.push({ mat, k });
      this.disposables.push(mat);
      const sprite = new T.Sprite(mat);
      sprite.scale.setScalar(scale);
      return sprite;
    };
    this.particle.add(make(2.6, 1));
    for (const u of GATES) {
      const halo = make(RADIUS * 3.2, 0.22);
      halo.position.copy(this.curve.getPointAt(u));
      this.scene.add(halo);
    }
  }
}
