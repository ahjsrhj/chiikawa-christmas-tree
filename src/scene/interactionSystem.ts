import * as THREE from 'three';

const BURST_SLOTS = 9;
const PARTICLES_PER_BURST = 320;
const TOTAL_BURST_PARTICLES = BURST_SLOTS * PARTICLES_PER_BURST;

interface HaloRing {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  birthTime: number;
  active: boolean;
}

export class InteractionSystem {
  public readonly group = new THREE.Group();

  private burstGeo: THREE.BufferGeometry;
  private burstMat: THREE.ShaderMaterial;
  private nextSlot = 0;

  private originAttr: THREE.BufferAttribute;
  private velAttr: THREE.BufferAttribute;
  private colorAttr: THREE.BufferAttribute;
  private metaAttr: THREE.BufferAttribute;

  private haloRings: HaloRing[] = [];
  private nextHalo = 0;

  private readonly festivePalettes: THREE.Color[][] = [
    [new THREE.Color('#ffe89e'), new THREE.Color('#ffae2b'), new THREE.Color('#ff2f5e')],
    [new THREE.Color('#d9f6ff'), new THREE.Color('#47d7ff'), new THREE.Color('#9f7aea')],
    [new THREE.Color('#fff0bd'), new THREE.Color('#ff6eb4'), new THREE.Color('#ffc947')],
    [new THREE.Color('#d2ffef'), new THREE.Color('#2ce8a2'), new THREE.Color('#ffd05c')]
  ];

  constructor() {
    const dummyPos = new Float32Array(TOTAL_BURST_PARTICLES * 3);
    const origins = new Float32Array(TOTAL_BURST_PARTICLES * 3);
    const velocities = new Float32Array(TOTAL_BURST_PARTICLES * 3);
    const colors = new Float32Array(TOTAL_BURST_PARTICLES * 3);
    const metas = new Float32Array(TOTAL_BURST_PARTICLES * 4);

    for (let i = 0; i < TOTAL_BURST_PARTICLES; i++) {
      metas[i * 4] = -100;
      metas[i * 4 + 1] = 1.6;
      metas[i * 4 + 2] = 2.2;
      metas[i * 4 + 3] = Math.random() * Math.PI * 2;
    }

    this.originAttr = new THREE.BufferAttribute(origins, 3);
    this.velAttr = new THREE.BufferAttribute(velocities, 3);
    this.colorAttr = new THREE.BufferAttribute(colors, 3);
    this.metaAttr = new THREE.BufferAttribute(metas, 4);

    this.burstGeo = new THREE.BufferGeometry();
    this.burstGeo.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
    this.burstGeo.setAttribute('aOrigin', this.originAttr);
    this.burstGeo.setAttribute('aVel', this.velAttr);
    this.burstGeo.setAttribute('aColor', this.colorAttr);
    this.burstGeo.setAttribute('aMeta', this.metaAttr);

    this.burstMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
      },
      vertexShader: /* glsl */ `
        attribute vec3 aOrigin;
        attribute vec3 aVel;
        attribute vec3 aColor;
        attribute vec4 aMeta;

        uniform float uTime;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vSpark;

        void main() {
          float age = uTime - aMeta.x;
          float life = aMeta.y;

          if (age < 0.0 || age > life) {
            vAlpha = 0.0;
            gl_PointSize = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          float t = age / life;
          float drag = (1.0 - exp(-age * 2.1)) / 2.1;
          vec3 pos = aOrigin + aVel * drag + vec3(0.0, -1.65 * age * age * 0.5, 0.0);

          pos.x += sin(age * 6.0 + aMeta.w) * 0.08 * t;
          pos.z += cos(age * 5.5 + aMeta.w) * 0.08 * t;

          float flash = exp(-age * 4.8);
          float twinkle = 0.45 + 0.55 * sin(uTime * 14.0 + aMeta.w * 10.0);
          float fadeOut = pow(max(0.0, 1.0 - t), 1.65);

          vColor = mix(aColor, vec3(1.0, 0.98, 0.90), flash * 0.55) * (0.95 + flash * 0.65);
          vAlpha = fadeOut * (0.35 + 0.40 * twinkle);
          vSpark = 0.35 + 0.55 * twinkle;

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          float sz = aMeta.z * (0.65 + (1.0 - t) * 0.7 + flash * 0.4);
          gl_PointSize = sz * uPixelRatio * (34.0 / max(-mvPos.z, 1.0));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vSpark;

        void main() {
          if (vAlpha < 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float edge = smoothstep(0.5, 0.32, d);

          float core = exp(-d * d * 30.0);
          float crossRay = (exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 5.5)
                          + exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 5.5)) * vSpark * 0.65;
          gl_FragColor = vec4(vColor, clamp(core + crossRay, 0.0, 1.0) * edge * vAlpha);
        }
      `
    });

    const points = new THREE.Points(this.burstGeo, this.burstMat);
    points.frustumCulled = false;
    this.group.add(points);

    const ringGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uProgress: { value: 1.0 },
          uColor: { value: new THREE.Color('#ffd970') }
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uProgress;
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            if (uProgress >= 1.0) discard;
            vec2 p = vUv - 0.5;
            float r = length(p) * 2.0;
            float targetR = mix(0.08, 0.92, pow(max(0.0, uProgress), 0.65));
            float dr = r - targetR;
            float ring = exp(-(dr * dr) * 95.0);
            float innerGlow = exp(-r * r * 14.0) * (1.0 - uProgress) * 0.45;
            float fade = pow(max(0.0, 1.0 - uProgress), 1.5);
            gl_FragColor = vec4(uColor * 1.15, (ring + innerGlow) * fade * 0.72);
          }
        `
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.haloRings.push({ mesh, material: mat, birthTime: -100, active: false });
    }
  }

  public spawnBurst(worldPoint: THREE.Vector3, elapsed: number, cameraPos: THREE.Vector3): number {
    const slot = this.nextSlot;
    this.nextSlot = (this.nextSlot + 1) % BURST_SLOTS;
    const baseIdx = slot * PARTICLES_PER_BURST;

    const paletteIdx = Math.floor(Math.random() * this.festivePalettes.length);
    const palette = this.festivePalettes[paletteIdx];

    const origins = this.originAttr.array as Float32Array;
    const vels = this.velAttr.array as Float32Array;
    const cols = this.colorAttr.array as Float32Array;
    const metas = this.metaAttr.array as Float32Array;

    for (let i = 0; i < PARTICLES_PER_BURST; i++) {
      const idx = baseIdx + i;

      const isRing = i < 65;
      let vx: number, vy: number, vz: number;
      if (isRing) {
        const ang = (i / 65) * Math.PI * 2 + Math.random() * 0.06;
        const spd = 4.0 + Math.random() * 1.4;
        vx = Math.cos(ang) * spd;
        vy = (Math.random() - 0.3) * 0.9 + 0.6;
        vz = Math.sin(ang) * spd;
      } else {
        const u = Math.random();
        const v = Math.random();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        const spd = 1.6 + Math.pow(Math.random(), 0.6) * 5.6;
        vx = Math.sin(phi) * Math.cos(theta) * spd;
        vy = Math.cos(phi) * spd + 1.0;
        vz = Math.sin(phi) * Math.sin(theta) * spd;
      }

      origins[idx * 3] = worldPoint.x;
      origins[idx * 3 + 1] = worldPoint.y;
      origins[idx * 3 + 2] = worldPoint.z;

      vels[idx * 3] = vx;
      vels[idx * 3 + 1] = vy;
      vels[idx * 3 + 2] = vz;

      const c = isRing ? palette[0] : palette[Math.floor(Math.random() * palette.length)];
      cols[idx * 3] = c.r;
      cols[idx * 3 + 1] = c.g;
      cols[idx * 3 + 2] = c.b;

      metas[idx * 4] = elapsed;
      metas[idx * 4 + 1] = 1.25 + Math.random() * 1.05;
      metas[idx * 4 + 2] = isRing ? 2.8 + Math.random() * 1.5 : 1.9 + Math.random() * 2.2;
      metas[idx * 4 + 3] = Math.random() * Math.PI * 2;
    }

    this.originAttr.needsUpdate = true;
    this.velAttr.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    this.metaAttr.needsUpdate = true;

    const halo = this.haloRings[this.nextHalo];
    this.nextHalo = (this.nextHalo + 1) % this.haloRings.length;
    halo.mesh.position.copy(worldPoint);
    halo.mesh.lookAt(cameraPos);
    halo.mesh.scale.set(4.0, 4.0, 1);
    halo.mesh.visible = true;
    halo.birthTime = elapsed;
    halo.active = true;
    halo.material.uniforms.uColor.value.copy(palette[1]);
    halo.material.uniforms.uProgress.value = 0;

    return paletteIdx * 0.25 + 0.08;
  }

  public update(elapsed: number, cameraPos: THREE.Vector3): void {
    this.burstMat.uniforms.uTime.value = elapsed;

    for (const h of this.haloRings) {
      if (!h.active) continue;
      const p = (elapsed - h.birthTime) / 0.85;
      if (p >= 1.0) {
        h.active = false;
        h.mesh.visible = false;
        h.material.uniforms.uProgress.value = 1.0;
      } else {
        h.mesh.lookAt(cameraPos);
        h.material.uniforms.uProgress.value = p;
      }
    }
  }

  public setPixelRatio(dpr: number): void {
    this.burstMat.uniforms.uPixelRatio.value = dpr;
  }
}
