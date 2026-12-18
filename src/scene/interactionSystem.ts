import * as THREE from 'three';

const BURST_SLOTS = 9;
const PARTICLES_PER_BURST = 380;
const TOTAL_BURST_PARTICLES = BURST_SLOTS * PARTICLES_PER_BURST;

interface HaloRing {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  birthTime: number;
  active: boolean;
}

/**
 * Tap / Click interactive 3D particle starburst fireworks + expanding luminous halo rings.
 * Uses a GPU ring buffer so spawning 380-particle festive starbursts costs virtually zero frame time!
 */
export class InteractionSystem {
  public readonly group = new THREE.Group();

  private burstGeo: THREE.BufferGeometry;
  private burstMat: THREE.ShaderMaterial;
  private nextSlot = 0;

  private originAttr: THREE.BufferAttribute;
  private velAttr: THREE.BufferAttribute;
  private colorAttr: THREE.BufferAttribute;
  private metaAttr: THREE.BufferAttribute; // x: birthTime, y: lifetime, z: size, w: phase

  private haloRings: HaloRing[] = [];
  private nextHalo = 0;

  private readonly festivePalettes: THREE.Color[][] = [
    [new THREE.Color('#fff5c0'), new THREE.Color('#ffbe3b'), new THREE.Color('#ff3e6c')],
    [new THREE.Color('#e8fbff'), new THREE.Color('#5be0ff'), new THREE.Color('#a78bfa')],
    [new THREE.Color('#fff8d6'), new THREE.Color('#ff85c0'), new THREE.Color('#ffd35c')],
    [new THREE.Color('#e2fff5'), new THREE.Color('#34f5b5'), new THREE.Color('#ffd970')]
  ];

  constructor() {
    const dummyPos = new Float32Array(TOTAL_BURST_PARTICLES * 3);
    const origins = new Float32Array(TOTAL_BURST_PARTICLES * 3);
    const velocities = new Float32Array(TOTAL_BURST_PARTICLES * 3);
    const colors = new Float32Array(TOTAL_BURST_PARTICLES * 3);
    const metas = new Float32Array(TOTAL_BURST_PARTICLES * 4);

    // Initialize birthTime far in the past so particles are hidden until tapped
    for (let i = 0; i < TOTAL_BURST_PARTICLES; i++) {
      metas[i * 4] = -100;
      metas[i * 4 + 1] = 1.6;
      metas[i * 4 + 2] = 3.0;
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
        attribute vec4 aMeta; // x: birth, y: lifetime, z: size, w: phase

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
          // Exponential air drag + gentle festive gravity arc
          float drag = (1.0 - exp(-age * 2.1)) / 2.1;
          vec3 pos = aOrigin + aVel * drag + vec3(0.0, -1.65 * age * age * 0.5, 0.0);

          // Graceful swirl shimmer as particles drift down
          pos.x += sin(age * 6.0 + aMeta.w) * 0.08 * t;
          pos.z += cos(age * 5.5 + aMeta.w) * 0.08 * t;

          float flash = exp(-age * 4.5);
          float twinkle = 0.45 + 0.55 * sin(uTime * 14.0 + aMeta.w * 10.0);
          float fadeOut = pow(max(0.0, 1.0 - t), 1.65);

          vColor = mix(aColor, vec3(1.0, 0.99, 0.93), flash * 0.75) * (1.25 + flash * 1.1);
          vAlpha = fadeOut * (0.55 + 0.45 * twinkle);
          vSpark = 0.4 + 0.6 * twinkle;

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          float sz = aMeta.z * (0.65 + (1.0 - t) * 0.85 + flash * 0.6);
          gl_PointSize = sz * uPixelRatio * (54.0 / max(-mvPos.z, 1.0));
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

          float core = exp(-d * d * 28.0);
          float crossRay = (exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 5.0)
                          + exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 5.0)) * vSpark * 0.75;
          gl_FragColor = vec4(vColor, clamp(core + crossRay, 0.0, 1.0) * vAlpha);
        }
      `
    });

    const points = new THREE.Points(this.burstGeo, this.burstMat);
    points.frustumCulled = false;
    this.group.add(points);

    // 4 reusable expanding 3D luminous halo shockwave rings
    const ringGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uProgress: { value: 1.0 },
          uColor: { value: new THREE.Color('#ffe28a') }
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
            float innerGlow = exp(-r * r * 14.0) * (1.0 - uProgress) * 0.85;
            float fade = pow(max(0.0, 1.0 - uProgress), 1.5);
            gl_FragColor = vec4(uColor * 1.6, (ring + innerGlow) * fade);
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

      // Spherical starburst + golden ring equator accent
      const isRing = i < 75;
      let vx: number, vy: number, vz: number;
      if (isRing) {
        const ang = (i / 75) * Math.PI * 2 + Math.random() * 0.06;
        const spd = 4.2 + Math.random() * 1.4;
        vx = Math.cos(ang) * spd;
        vy = (Math.random() - 0.3) * 0.9 + 0.6;
        vz = Math.sin(ang) * spd;
      } else {
        const u = Math.random();
        const v = Math.random();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        const spd = 1.6 + Math.pow(Math.random(), 0.6) * 5.8;
        vx = Math.sin(phi) * Math.cos(theta) * spd;
        vy = Math.cos(phi) * spd + 1.1; // Slight upward festive bloom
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
      metas[idx * 4 + 1] = 1.25 + Math.random() * 1.1; // lifetime
      metas[idx * 4 + 2] = isRing ? 4.4 + Math.random() * 2.2 : 2.6 + Math.random() * 3.4;
      metas[idx * 4 + 3] = Math.random() * Math.PI * 2;
    }

    this.originAttr.needsUpdate = true;
    this.velAttr.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    this.metaAttr.needsUpdate = true;

    // Trigger billboarded shockwave halo ring facing the camera
    const halo = this.haloRings[this.nextHalo];
    this.nextHalo = (this.nextHalo + 1) % this.haloRings.length;
    halo.mesh.position.copy(worldPoint);
    halo.mesh.lookAt(cameraPos);
    halo.mesh.scale.set(4.4, 4.4, 1);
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
