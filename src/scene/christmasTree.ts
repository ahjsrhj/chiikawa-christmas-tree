import * as THREE from 'three';
import { AudioMetrics, RippleEvent } from '../types';
import { SceneTheme } from './themes';

const MAX_RIPPLES = 3;

const RIPPLE_UNIFORMS_GLSL = /* glsl */ `
  uniform vec3 uRippleOrigin0;
  uniform vec3 uRippleOrigin1;
  uniform vec3 uRippleOrigin2;
  uniform float uRippleAge0;
  uniform float uRippleAge1;
  uniform float uRippleAge2;
  uniform float uRippleHue0;
  uniform float uRippleHue1;
  uniform float uRippleHue2;

  vec3 hsv2rgb(vec3 c) {
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
  }

  void applySingleRipple(vec3 pos, vec3 origin, float age, float hue, inout vec3 disp, inout vec3 flashCol, inout float flashAmt) {
    if (age < 0.0 || age > 2.4) return;
    float waveRadius = age * 6.8;
    float dist = length(pos - origin);
    float dDiff = dist - waveRadius;
    float band = exp(-(dDiff * dDiff) * 1.6);
    float decay = exp(-age * 1.55) * smoothstep(0.0, 0.06, age);
    float strength = band * decay;
    vec3 dir = normalize(pos - origin + vec3(0.0001, 0.02, 0.0001));
    disp += dir * strength * 0.52;
    vec3 rCol = mix(vec3(1.0, 0.88, 0.55), hsv2rgb(vec3(fract(hue + dist * 0.09), 0.78, 1.0)), 0.55);
    flashCol += rCol * strength * 0.95;
    flashAmt += strength;
  }
`;

function createRippleUniforms() {
  return {
    uRippleOrigin0: { value: new THREE.Vector3(0, 5, 0) },
    uRippleOrigin1: { value: new THREE.Vector3(0, 5, 0) },
    uRippleOrigin2: { value: new THREE.Vector3(0, 5, 0) },
    uRippleAge0: { value: 99 },
    uRippleAge1: { value: 99 },
    uRippleAge2: { value: 99 },
    uRippleHue0: { value: 0.1 },
    uRippleHue1: { value: 0.55 },
    uRippleHue2: { value: 0.85 }
  };
}

/** Evaluates the sculpted 8-tier evergreen branch envelope radius at height h (0..1) and angle theta */
function treeEnvelopeRadius(h: number, theta: number): { radius: number; tierFrac: number; lobe: number } {
  const tiers = 8.0;
  const tierPos = h * tiers;
  const tierIndex = Math.floor(tierPos);
  const tierFrac = tierPos - tierIndex;

  const baseCone = 3.62 * Math.pow(Math.max(0.0, 1.0 - h * 0.985), 0.86);
  const tierFlare = 1.0 + 0.28 * Math.pow(1.0 - tierFrac, 1.35) * (1.0 - h * 0.35);

  const boughCount = Math.max(5, Math.round(13 - tierIndex * 0.95));
  const lobeAngle = theta * boughCount + tierIndex * 1.37;
  const lobe = 1.0 + 0.16 * Math.cos(lobeAngle) * (1.0 - h * 0.25);

  return {
    radius: baseCone * tierFlare * lobe,
    tierFrac,
    lobe
  };
}

export class ChristmasTree {
  public readonly group = new THREE.Group();
  private materials: THREE.ShaderMaterial[] = [];
  private foliageMat!: THREE.ShaderMaterial;
  private ribbonMat!: THREE.ShaderMaterial;
  private baubleMat!: THREE.ShaderMaterial;
  private sparkleMat!: THREE.ShaderMaterial;
  private starMat!: THREE.ShaderMaterial;
  private giftsMat!: THREE.ShaderMaterial;
  private baseRingMat!: THREE.ShaderMaterial;
  private dustMat!: THREE.ShaderMaterial;
  private starGroup = new THREE.Group();
  private starHaloSprite!: THREE.Sprite;

  public readonly hitMesh: THREE.Mesh;

  constructor(initialTheme: SceneTheme) {
    this.buildFoliage(initialTheme);
    this.buildRibbons(initialTheme);
    this.buildBaubles(initialTheme);
    this.buildSparkles(initialTheme);
    this.buildStarTopper(initialTheme);
    this.buildGiftsAndBaseRing(initialTheme);
    this.buildRisingStardust(initialTheme);

    // Invisible cone proxy for accurate 3D tap raycasting
    const hitGeo = new THREE.ConeGeometry(4.0, 10.8, 16);
    hitGeo.translate(0, 5.4, 0);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.hitMesh = new THREE.Mesh(hitGeo, hitMat);
    this.group.add(this.hitMesh);
  }

  /** Layer 1: Sculpted 8-tier evergreen pine foliage (trunk drawn FIRST so pine boughs naturally drape over it!) */
  private buildFoliage(theme: SceneTheme): void {
    const trunkCount = 700;
    const foliageCount = 24500;
    const total = trunkCount + foliageCount;

    const positions = new Float32Array(total * 3);
    const radialArr = new Float32Array(total);
    const heightArr = new Float32Array(total);
    const sizeArr = new Float32Array(total);
    const phaseArr = new Float32Array(total);
    const kindArr = new Float32Array(total); // 0 = pine body, 1 = frosted gold/ice tip, 2 = base cedar trunk

    // Draw base trunk FIRST (indices 0..trunkCount-1) strictly tucked under the lower pine skirt
    for (let i = 0; i < trunkCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const t = Math.random();
      const r = (0.38 - t * 0.10) * (0.45 + 0.55 * Math.random());
      const y = t * 1.02;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(theta) * r;
      heightArr[i] = t * 0.10;
      radialArr[i] = 0.0;
      phaseArr[i] = Math.random() * Math.PI * 2;
      kindArr[i] = 2.0;
      sizeArr[i] = 1.5 + Math.random() * 1.0;
    }

    // Draw 8-tier sculpted evergreen boughs AFTER trunk
    for (let j = 0; j < foliageCount; j++) {
      const i = trunkCount + j;
      const h = 1.0 - Math.pow(Math.random(), 0.72);
      const theta = Math.random() * Math.PI * 2;
      const env = treeEnvelopeRadius(h, theta);

      const u = Math.random();
      const radialFrac = u < 0.78 ? 0.56 + 0.44 * Math.pow(Math.random(), 0.45) : Math.random() * 0.6;
      const r = env.radius * radialFrac;

      const droop = 0.34 * Math.pow(radialFrac, 1.75) * (1.0 - h * 0.45);
      const jitterY = (Math.random() - 0.5) * 0.14;
      const y = 0.85 + h * 9.25 - droop + jitterY;

      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.max(0.32, y);
      positions[i * 3 + 2] = Math.sin(theta) * r;

      radialArr[i] = radialFrac;
      heightArr[i] = h;
      phaseArr[i] = Math.random() * Math.PI * 2;

      const isTip = radialFrac > 0.88 && Math.random() > 0.62;
      kindArr[i] = isTip ? 1.0 : 0.0;
      sizeArr[i] = isTip ? 1.7 + Math.random() * 1.6 : 1.5 + Math.random() * 1.4;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aRadial', new THREE.BufferAttribute(radialArr, 1));
    geo.setAttribute('aHeight', new THREE.BufferAttribute(heightArr, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));
    geo.setAttribute('aKind', new THREE.BufferAttribute(kindArr, 1));

    this.foliageMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uInnerColor: { value: theme.foliageInner.clone() },
        uOuterColor: { value: theme.foliageOuter.clone() },
        uTipColor: { value: theme.foliageTip.clone() },
        uDayMix: { value: theme.dayMix },
        uAudioBass: { value: 0 },
        uAudioTreble: { value: 0 },
        ...createRippleUniforms()
      },
      vertexShader: /* glsl */ `
        attribute float aRadial;
        attribute float aHeight;
        attribute float aSize;
        attribute float aPhase;
        attribute float aKind;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform vec3 uInnerColor;
        uniform vec3 uOuterColor;
        uniform vec3 uTipColor;
        uniform float uDayMix;
        uniform float uAudioBass;
        uniform float uAudioTreble;

        ${RIPPLE_UNIFORMS_GLSL}

        varying vec3 vColor;
        varying float vAlpha;
        varying float vSparkle;

        void main() {
          vec3 pos = position;

          float swayAmt = (0.03 + aHeight * 0.09) * (0.35 + aRadial * 0.65);
          pos.x += sin(uTime * 0.95 + aHeight * 4.0 + aPhase) * swayAmt;
          pos.z += cos(uTime * 0.82 + aHeight * 3.5 + aPhase) * swayAmt;
          pos.y += sin(uTime * 1.4 + aPhase * 2.0) * 0.02;
          pos.xz *= (1.0 + uAudioBass * 0.028 * aRadial);

          vec3 disp = vec3(0.0);
          vec3 flashCol = vec3(0.0);
          float flashAmt = 0.0;
          applySingleRipple(pos, uRippleOrigin0, uRippleAge0, uRippleHue0, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin1, uRippleAge1, uRippleHue1, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin2, uRippleAge2, uRippleHue2, disp, flashCol, flashAmt);
          pos += disp;

          float twinkle = 0.55 + 0.45 * sin(uTime * (2.0 + fract(aPhase) * 2.2) + aPhase * 6.28);
          vec3 col;
          if (aKind > 1.5) {
            // Deep rich cedar bark trunk
            col = mix(vec3(0.16, 0.08, 0.03), vec3(0.34, 0.18, 0.08), 0.35 + 0.35 * twinkle);
            vAlpha = 0.86;
            vSparkle = 0.02;
          } else if (aKind > 0.5) {
            // Frosted gold / ice-crystal branch tips (subtle bloom accent)
            col = mix(uOuterColor, uTipColor, 0.58 + 0.38 * twinkle);
            col *= (0.85 + twinkle * 0.28 + uAudioTreble * 0.25);
            vAlpha = 0.88;
            vSparkle = 0.55 * twinkle;
          } else {
            // Deep rich emerald pine body (kept well below bloom threshold for sculptural clarity!)
            float shade = smoothstep(0.08, 0.95, aRadial);
            col = mix(uInnerColor, uOuterColor, shade);
            col *= (0.76 + 0.24 * aHeight + 0.14 * twinkle);
            col += vec3(0.04, 0.09, 0.03) * aHeight * uDayMix;
            vAlpha = mix(0.76, 0.90, uDayMix);
            vSparkle = 0.08 * twinkle;
          }

          col += flashCol * 0.95;
          vColor = col;

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          float pulseSize = 1.0 + flashAmt * 0.65;
          gl_PointSize = aSize * pulseSize * uPixelRatio * (32.0 / max(-mvPos.z, 1.0));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vSparkle;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          float edge = smoothstep(0.5, 0.28, d);
          float core = exp(-d * d * 20.0);
          float crossRay = (exp(-abs(uv.x) * 24.0) * exp(-abs(uv.y) * 6.0)
                          + exp(-abs(uv.y) * 24.0) * exp(-abs(uv.x) * 6.0)) * vSparkle;

          vec3 finalCol = vColor + vec3(1.0, 0.96, 0.85) * (core * 0.14 + crossRay * 0.38);
          float alpha = clamp((edge * 0.82 + crossRay * 0.3) * vAlpha, 0.0, 1.0);
          gl_FragColor = vec4(finalCol, alpha);
        }
      `
    });

    this.materials.push(this.foliageMat);
    this.group.add(new THREE.Points(geo, this.foliageMat));
  }

  /** Layer 2: Dual Liquid-Starlight Spiral Ribbons (calibrated low-alpha additive -> rich gleaming gold, zero whiteout) */
  private buildRibbons(theme: SceneTheme): void {
    const count = 5200;
    const positions = new Float32Array(count * 3);
    const progressArr = new Float32Array(count);
    const strandArr = new Float32Array(count);
    const sizeArr = new Float32Array(count);
    const phaseArr = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const strand = i % 2;
      const t = Math.random();
      const turns = 4.6;
      const theta = t * Math.PI * 2 * turns + strand * Math.PI;
      const env = treeEnvelopeRadius(t, theta);

      const ribbonOffset = (Math.random() - 0.5) * (0.24 * (1.0 - t * 0.45));
      const radialOffset = 0.18 + Math.random() * 0.12;
      const r = env.radius * 0.99 + radialOffset;
      const y = 0.88 + t * 9.2 + ribbonOffset;

      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(theta) * r;

      progressArr[i] = t;
      strandArr[i] = strand;
      sizeArr[i] = 1.2 + Math.random() * 1.4;
      phaseArr[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aProgress', new THREE.BufferAttribute(progressArr, 1));
    geo.setAttribute('aStrand', new THREE.BufferAttribute(strandArr, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));

    this.ribbonMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uPrimary: { value: theme.ribbonPrimary.clone() },
        uSecondary: { value: theme.ribbonSecondary.clone() },
        uDayMix: { value: theme.dayMix },
        uAudioMid: { value: 0 },
        uAudioTreble: { value: 0 },
        ...createRippleUniforms()
      },
      vertexShader: /* glsl */ `
        attribute float aProgress;
        attribute float aStrand;
        attribute float aSize;
        attribute float aPhase;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform vec3 uPrimary;
        uniform vec3 uSecondary;
        uniform float uDayMix;
        uniform float uAudioMid;
        uniform float uAudioTreble;

        ${RIPPLE_UNIFORMS_GLSL}

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vec3 pos = position;

          float wave = sin(uTime * 1.8 - aProgress * 12.0 + aPhase) * 0.045;
          vec2 radialDir = normalize(pos.xz + vec2(0.0001));
          pos.xz += radialDir * (wave + uAudioMid * 0.06);
          pos.y += cos(uTime * 1.4 - aProgress * 9.0 + aPhase) * 0.03;

          vec3 disp = vec3(0.0);
          vec3 flashCol = vec3(0.0);
          float flashAmt = 0.0;
          applySingleRipple(pos, uRippleOrigin0, uRippleAge0, uRippleHue0, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin1, uRippleAge1, uRippleHue1, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin2, uRippleAge2, uRippleHue2, disp, flashCol, flashAmt);
          pos += disp * 1.15;

          // Flowing light beads racing upward along the spiral ribbons
          float flow1 = pow(max(0.0, 0.5 + 0.5 * sin(aProgress * 22.0 - uTime * 3.6 + aStrand * 3.14)), 6.0);
          float flow2 = pow(max(0.0, 0.5 + 0.5 * sin(aProgress * 9.0 - uTime * 2.0)), 3.0);
          float shimmer = 0.65 + 0.35 * sin(uTime * 4.5 + aPhase * 8.0);

          vec3 baseCol = aStrand < 0.5 ? uPrimary : mix(uPrimary, uSecondary, 0.78);
          vec3 hotCol = vec3(1.0, 0.94, 0.75);
          vec3 col = mix(baseCol, hotCol, flow1 * 0.55 + uAudioTreble * 0.18);

          float intensity = (0.72 + flow1 * 0.95 + flow2 * 0.32 + uAudioMid * 0.42) * shimmer;
          intensity *= mix(1.05, 0.88, uDayMix);
          vColor = col * intensity + flashCol * 0.85;
          // Distinct gleaming golden silk spiral around the tree without overexposing
          vAlpha = clamp(0.28 + flow1 * 0.34 + flashAmt * 0.28, 0.0, 0.82);

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          float sz = aSize * (0.95 + flow1 * 0.6 + uAudioTreble * 0.25 + flashAmt * 0.5);
          gl_PointSize = sz * uPixelRatio * (33.0 / max(-mvPos.z, 1.0));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float edge = smoothstep(0.5, 0.30, d);
          float core = exp(-d * d * 24.0);
          float halo = exp(-d * d * 7.0) * 0.35;
          gl_FragColor = vec4(vColor, (core + halo) * edge * vAlpha);
        }
      `
    });

    this.materials.push(this.ribbonMat);
    this.group.add(new THREE.Points(geo, this.ribbonMat));
  }

  /** Layer 3A: Saturated Luxury Jewel Baubles (NormalBlending -> vivid ruby/gold/sapphire/pearl spheres) */
  private buildBaubles(theme: SceneTheme): void {
    const count = 1400;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizeArr = new Float32Array(count);
    const phaseArr = new Float32Array(count);

    const jewelPalette = [
      new THREE.Color('#ff1f4b'), // Deep Ruby
      new THREE.Color('#ffbe33'), // Royal Gold
      new THREE.Color('#1cc4ff'), // Ice Sapphire
      new THREE.Color('#fff0db'), // Warm Pearl
      new THREE.Color('#ff55b8'), // Rose Quartz
      new THREE.Color('#ff7b24')  // Warm Amber
    ];

    for (let i = 0; i < count; i++) {
      const h = 0.03 + Math.pow(Math.random(), 0.76) * 0.92;
      const theta = Math.random() * Math.PI * 2;
      const env = treeEnvelopeRadius(h, theta);

      const radialFrac = 0.88 + Math.random() * 0.16;
      const r = env.radius * radialFrac;
      const droop = 0.34 * Math.pow(Math.min(radialFrac, 1.0), 1.75) * (1.0 - h * 0.45);
      const y = 0.85 + h * 9.25 - droop + (Math.random() - 0.5) * 0.12;

      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.max(0.45, y);
      positions[i * 3 + 2] = Math.sin(theta) * r;

      const col = jewelPalette[Math.floor(Math.random() * jewelPalette.length)];
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;

      sizeArr[i] = 2.4 + Math.random() * 2.2;
      phaseArr[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));

    this.baubleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uDayMix: { value: theme.dayMix },
        uAudioBass: { value: 0 },
        uAudioTreble: { value: 0 },
        ...createRippleUniforms()
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uDayMix;
        uniform float uAudioBass;
        uniform float uAudioTreble;

        ${RIPPLE_UNIFORMS_GLSL}

        varying vec3 vColor;
        varying float vGlow;

        void main() {
          vec3 pos = position;
          float h = clamp(pos.y / 10.0, 0.0, 1.0);
          float swayAmt = 0.03 + h * 0.09;
          pos.x += sin(uTime * 0.95 + h * 4.0 + aPhase) * swayAmt;
          pos.z += cos(uTime * 0.82 + h * 3.5 + aPhase) * swayAmt;
          pos.xz *= (1.0 + uAudioBass * 0.028);

          vec3 disp = vec3(0.0);
          vec3 flashCol = vec3(0.0);
          float flashAmt = 0.0;
          applySingleRipple(pos, uRippleOrigin0, uRippleAge0, uRippleHue0, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin1, uRippleAge1, uRippleHue1, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin2, uRippleAge2, uRippleHue2, disp, flashCol, flashAmt);
          pos += disp * 1.1;

          float tw = 0.72 + 0.28 * sin(uTime * (1.8 + fract(aPhase) * 2.0) + aPhase * 8.0);
          vColor = aColor * (0.78 + tw * 0.30 + uAudioTreble * 0.18) + flashCol * 0.85;
          vGlow = tw;

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          float sz = aSize * (0.92 + uAudioBass * 0.18 + flashAmt * 0.45);
          gl_PointSize = sz * uPixelRatio * (32.0 / max(-mvPos.z, 1.0));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vGlow;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          // Glossy spherical ornament shading with crisp glass specular highlight
          float orb = smoothstep(0.46, 0.34, d);
          float rim = smoothstep(0.44, 0.16, d);
          float spec = exp(-length(uv - vec2(-0.12, -0.12)) * 16.0);
          vec3 col = vColor * (0.55 + rim * 0.55) + vec3(1.0, 0.99, 0.95) * spec * 0.85;
          gl_FragColor = vec4(col, orb * 0.94);
        }
      `
    });

    this.materials.push(this.baubleMat);
    this.group.add(new THREE.Points(geo, this.baubleMat));
  }

  /** Layer 3B: Selective 4-Point Diffraction Diamond Fairy Sparkles (Additive -> delicate starlight bloom!) */
  private buildSparkles(theme: SceneTheme): void {
    const count = 950;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizeArr = new Float32Array(count);
    const phaseArr = new Float32Array(count);

    const sparklePalette = [
      new THREE.Color('#ffe28a'),
      new THREE.Color('#ffffff'),
      new THREE.Color('#8ae8ff'),
      new THREE.Color('#ff9bd2')
    ];

    for (let i = 0; i < count; i++) {
      const h = 0.04 + Math.pow(Math.random(), 0.78) * 0.94;
      const theta = Math.random() * Math.PI * 2;
      const env = treeEnvelopeRadius(h, theta);

      const radialFrac = 0.92 + Math.random() * 0.16;
      const r = env.radius * radialFrac;
      const droop = 0.34 * Math.pow(Math.min(radialFrac, 1.0), 1.75) * (1.0 - h * 0.45);
      const y = 0.85 + h * 9.25 - droop + (Math.random() - 0.5) * 0.14;

      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.max(0.45, y);
      positions[i * 3 + 2] = Math.sin(theta) * r;

      const col = sparklePalette[Math.floor(Math.random() * sparklePalette.length)];
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;

      sizeArr[i] = 2.6 + Math.random() * 3.0;
      phaseArr[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));

    this.sparkleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uDayMix: { value: theme.dayMix },
        uAudioBass: { value: 0 },
        uAudioTreble: { value: 0 },
        ...createRippleUniforms()
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uDayMix;
        uniform float uAudioBass;
        uniform float uAudioTreble;

        ${RIPPLE_UNIFORMS_GLSL}

        varying vec3 vColor;
        varying float vTwinkle;

        void main() {
          vec3 pos = position;
          float h = clamp(pos.y / 10.0, 0.0, 1.0);
          float swayAmt = 0.03 + h * 0.09;
          pos.x += sin(uTime * 0.95 + h * 4.0 + aPhase) * swayAmt;
          pos.z += cos(uTime * 0.82 + h * 3.5 + aPhase) * swayAmt;
          pos.xz *= (1.0 + uAudioBass * 0.028);

          vec3 disp = vec3(0.0);
          vec3 flashCol = vec3(0.0);
          float flashAmt = 0.0;
          applySingleRipple(pos, uRippleOrigin0, uRippleAge0, uRippleHue0, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin1, uRippleAge1, uRippleHue1, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin2, uRippleAge2, uRippleHue2, disp, flashCol, flashAmt);
          pos += disp * 1.15;

          // Sharp asynchronous twinkling so only a curated subset peaks into bloom at any instant
          float speed = 2.6 + fract(aPhase * 3.1) * 3.2;
          float tw = pow(max(0.0, 0.5 + 0.5 * sin(uTime * speed + aPhase * 12.0)), 3.2);
          tw = clamp(0.18 + tw * 0.95 + uAudioTreble * 0.42 + flashAmt * 0.85, 0.0, 1.5);

          vColor = aColor * mix(1.22, 0.96, uDayMix) + flashCol;
          vTwinkle = tw;

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          float sz = aSize * (0.72 + tw * 0.62);
          gl_PointSize = sz * uPixelRatio * (38.0 / max(-mvPos.z, 1.0));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vTwinkle;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float edge = smoothstep(0.5, 0.34, d);

          float core = exp(-d * d * 42.0);
          float hRay = exp(-abs(uv.y) * 32.0) * exp(-abs(uv.x) * 5.2);
          float vRay = exp(-abs(uv.x) * 32.0) * exp(-abs(uv.y) * 5.2);
          float star = (core * 1.15 + (hRay + vRay) * 0.72) * edge;

          vec3 col = mix(vColor, vec3(1.0, 0.99, 0.94), clamp(core * 0.75, 0.0, 1.0));
          gl_FragColor = vec4(col * vTwinkle, clamp(star, 0.0, 1.0) * 0.78);
        }
      `
    });

    this.materials.push(this.sparkleMat);
    this.group.add(new THREE.Points(geo, this.sparkleMat));
  }

  /** Layer 4: Sculpted 3D 8-Pointed Crystalline Bethlehem Star + Orbiting Stardust Rings */
  private buildStarTopper(theme: SceneTheme): void {
    this.starGroup.position.set(0, 10.55, 0);
    this.group.add(this.starGroup);

    const starCount = 720;
    const ringCount = 420;
    const total = starCount + ringCount;
    const positions = new Float32Array(total * 3);
    const sizeArr = new Float32Array(total);
    const phaseArr = new Float32Array(total);
    const kindArr = new Float32Array(total);

    const spikes: THREE.Vector3[] = [
      new THREE.Vector3(0, 1.15, 0),
      new THREE.Vector3(0, -0.88, 0),
      new THREE.Vector3(0.92, 0, 0),
      new THREE.Vector3(-0.92, 0, 0),
      new THREE.Vector3(0, 0, 0.92),
      new THREE.Vector3(0, 0, -0.92),
      new THREE.Vector3(0.60, 0.60, 0),
      new THREE.Vector3(-0.60, 0.60, 0),
      new THREE.Vector3(0.60, -0.60, 0),
      new THREE.Vector3(-0.60, -0.60, 0),
      new THREE.Vector3(0, 0.60, 0.60),
      new THREE.Vector3(0, 0.60, -0.60),
      new THREE.Vector3(0, -0.60, 0.60),
      new THREE.Vector3(0, -0.60, -0.60)
    ];

    for (let i = 0; i < starCount; i++) {
      const spike = spikes[i % spikes.length];
      const t = Math.pow(Math.random(), 0.72);
      const thickness = (1.0 - t) * 0.19;
      const jitter = new THREE.Vector3(
        (Math.random() - 0.5) * thickness,
        (Math.random() - 0.5) * thickness,
        (Math.random() - 0.5) * thickness
      );
      const p = spike.clone().multiplyScalar(t).add(jitter);
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z;

      sizeArr[i] = 1.4 + (1.0 - t) * 1.4 + Math.random() * 0.9;
      phaseArr[i] = Math.random() * Math.PI * 2;
      kindArr[i] = 0.0;
    }

    for (let j = 0; j < ringCount; j++) {
      const i = starCount + j;
      const ringIdx = j % 2;
      const angle = Math.random() * Math.PI * 2;
      const radius = (ringIdx === 0 ? 1.25 : 1.54) + (Math.random() - 0.5) * 0.1;
      const p = new THREE.Vector3(Math.cos(angle) * radius, (Math.random() - 0.5) * 0.05, Math.sin(angle) * radius);
      if (ringIdx === 0) {
        p.applyAxisAngle(new THREE.Vector3(1, 0, 0.4).normalize(), 0.55);
      } else {
        p.applyAxisAngle(new THREE.Vector3(-0.6, 0, 1).normalize(), -0.62);
      }
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z;

      sizeArr[i] = 1.1 + Math.random() * 1.2;
      phaseArr[i] = angle;
      kindArr[i] = 1.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));
    geo.setAttribute('aKind', new THREE.BufferAttribute(kindArr, 1));

    this.starMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uStarColor: { value: theme.starColor.clone() },
        uAudioEnergy: { value: 0 },
        uAudioTreble: { value: 0 }
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        attribute float aKind;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uAudioEnergy;
        uniform float uAudioTreble;

        varying float vKind;
        varying float vGlow;

        void main() {
          vec3 pos = position;
          float pulse = 1.0 + sin(uTime * 2.6) * 0.03 + uAudioEnergy * 0.10;
          if (aKind < 0.5) {
            pos *= pulse;
          } else {
            float c = cos(uTime * 0.65);
            float s = sin(uTime * 0.65);
            pos.xz = mat2(c, -s, s, c) * pos.xz;
          }

          float tw = 0.65 + 0.35 * sin(uTime * 5.0 + aPhase * 8.0);
          vKind = aKind;
          vGlow = tw * (0.9 + uAudioTreble * 0.35);

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aSize * (0.85 + tw * 0.25) * uPixelRatio * (30.0 / max(-mvPos.z, 1.0));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uStarColor;
        varying float vKind;
        varying float vGlow;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float edge = smoothstep(0.5, 0.32, d);

          float core = exp(-d * d * 28.0);
          float ray = (exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 6.0)
                     + exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 6.0)) * (vKind < 0.5 ? 0.55 : 0.2);
          vec3 col = mix(uStarColor, vec3(1.0, 0.98, 0.90), clamp(core * 0.65, 0.0, 1.0));
          float alpha = (vKind < 0.5 ? 0.34 : 0.28) * clamp(core + ray, 0.0, 1.0) * edge;
          gl_FragColor = vec4(col * vGlow, alpha);
        }
      `
    });

    this.materials.push(this.starMat);
    this.starGroup.add(new THREE.Points(geo, this.starMat));

    // Delicate star-flare halo behind the sculpted crystal star
    const haloTex = this.createStarHaloTexture();
    const spriteMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: theme.starColor.clone(),
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.starHaloSprite = new THREE.Sprite(spriteMat);
    this.starHaloSprite.scale.set(2.7, 2.7, 1);
    this.starGroup.add(this.starHaloSprite);
  }

  private createStarHaloTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const cx = size / 2;
    const cy = size / 2;

    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
    grad.addColorStop(0.0, 'rgba(255, 250, 225, 0.85)');
    grad.addColorStop(0.22, 'rgba(255, 224, 145, 0.34)');
    grad.addColorStop(0.55, 'rgba(255, 190, 95, 0.08)');
    grad.addColorStop(1.0, 'rgba(255, 180, 90, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 4);
      const len = i % 2 === 0 ? cx * 0.92 : cx * 0.56;
      const width = i % 2 === 0 ? 4.0 : 2.4;
      const g = ctx.createLinearGradient(-len, 0, len, 0);
      g.addColorStop(0.0, 'rgba(255, 240, 190, 0.0)');
      g.addColorStop(0.5, 'rgba(255, 250, 228, 0.60)');
      g.addColorStop(1.0, 'rgba(255, 240, 190, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(-len, -width / 2, len * 2, width);
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  /** Layer 5: Crisp Particle Gift Boxes (NormalBlending) + Luminous Base Aura Ring (AdditiveBlending) */
  private buildGiftsAndBaseRing(theme: SceneTheme): void {
    const giftSpecs = [
      { x: 1.62, z: 1.32, w: 0.92, h: 0.78, d: 0.92, rot: 0.35, boxCol: '#e11d48', ribCol: '#ffd166' },
      { x: -1.72, z: 1.22, w: 1.05, h: 0.68, d: 0.85, rot: -0.48, boxCol: '#2563eb', ribCol: '#fff0bf' },
      { x: 0.25, z: 2.02, w: 0.78, h: 0.64, d: 0.78, rot: 0.18, boxCol: '#f59e0b', ribCol: '#ff2e55' },
      { x: -1.52, z: -1.42, w: 0.96, h: 0.85, d: 0.96, rot: 0.72, boxCol: '#a855f7', ribCol: '#ffe28a' },
      { x: 1.68, z: -1.32, w: 0.86, h: 0.66, d: 0.82, rot: -0.25, boxCol: '#059669', ribCol: '#ffd166' },
      { x: -0.35, z: -1.95, w: 0.78, h: 0.56, d: 0.78, rot: 0.52, boxCol: '#ec4899', ribCol: '#a5f3fc' },
      { x: 2.42, z: 0.14, w: 0.70, h: 0.54, d: 0.70, rot: 0.95, boxCol: '#eab308', ribCol: '#ffffff' }
    ];

    const perGift = 300;
    const giftTotal = giftSpecs.length * perGift;

    const gPos = new Float32Array(giftTotal * 3);
    const gCol = new Float32Array(giftTotal * 3);
    const gSize = new Float32Array(giftTotal);
    const gPhase = new Float32Array(giftTotal);

    let idx = 0;
    for (const g of giftSpecs) {
      const boxColor = new THREE.Color(g.boxCol);
      const ribColor = new THREE.Color(g.ribCol);
      const cosR = Math.cos(g.rot);
      const sinR = Math.sin(g.rot);

      for (let k = 0; k < perGift; k++) {
        let lx = 0, ly = 0, lz = 0;
        let isRibbon = false;

        if (k < 44) {
          const t = (k / 44) * Math.PI * 2;
          const loop = Math.sin(2 * t) * 0.24;
          lx = Math.cos(t) * loop;
          lz = Math.sin(t) * loop;
          ly = g.h + Math.abs(Math.sin(2 * t)) * 0.16;
          isRibbon = true;
        } else if (k < 105) {
          isRibbon = true;
          const axis = k % 2 === 0;
          const s = Math.random();
          if (s < 0.35) {
            lx = axis ? (Math.random() - 0.5) * 0.12 : (Math.random() - 0.5) * g.w;
            lz = axis ? (Math.random() - 0.5) * g.d : (Math.random() - 0.5) * 0.12;
            ly = g.h + 0.01;
          } else {
            const sign = Math.random() > 0.5 ? 1 : -1;
            lx = axis ? (Math.random() - 0.5) * 0.12 : sign * g.w * 0.505;
            lz = axis ? sign * g.d * 0.505 : (Math.random() - 0.5) * 0.12;
            ly = Math.random() * g.h;
          }
        } else {
          const face = Math.floor(Math.random() * 5);
          const u = Math.random() - 0.5;
          const v = Math.random() - 0.5;
          if (face === 0) { lx = u * g.w; ly = g.h; lz = v * g.d; }
          else if (face === 1) { lx = g.w * 0.5; ly = (v + 0.5) * g.h; lz = u * g.d; }
          else if (face === 2) { lx = -g.w * 0.5; ly = (v + 0.5) * g.h; lz = u * g.d; }
          else if (face === 3) { lx = u * g.w; ly = (v + 0.5) * g.h; lz = g.d * 0.5; }
          else { lx = u * g.w; ly = (v + 0.5) * g.h; lz = -g.d * 0.5; }
        }

        gPos[idx * 3] = g.x + lx * cosR - lz * sinR;
        gPos[idx * 3 + 1] = ly + 0.04;
        gPos[idx * 3 + 2] = g.z + lx * sinR + lz * cosR;

        const c = isRibbon ? ribColor : boxColor;
        gCol[idx * 3] = c.r;
        gCol[idx * 3 + 1] = c.g;
        gCol[idx * 3 + 2] = c.b;
        gSize[idx] = isRibbon ? 1.8 + Math.random() * 0.9 : 1.4 + Math.random() * 0.9;
        gPhase[idx] = Math.random() * Math.PI * 2;
        idx++;
      }
    }

    const giftGeo = new THREE.BufferGeometry();
    giftGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
    giftGeo.setAttribute('aColor', new THREE.BufferAttribute(gCol, 3));
    giftGeo.setAttribute('aSize', new THREE.BufferAttribute(gSize, 1));
    giftGeo.setAttribute('aPhase', new THREE.BufferAttribute(gPhase, 1));

    this.giftsMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uDayMix: { value: theme.dayMix },
        uAudioEnergy: { value: 0 },
        ...createRippleUniforms()
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uDayMix;
        uniform float uAudioEnergy;

        ${RIPPLE_UNIFORMS_GLSL}

        varying vec3 vColor;

        void main() {
          vec3 pos = position;
          vec3 disp = vec3(0.0);
          vec3 flashCol = vec3(0.0);
          float flashAmt = 0.0;
          applySingleRipple(pos, uRippleOrigin0, uRippleAge0, uRippleHue0, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin1, uRippleAge1, uRippleHue1, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin2, uRippleAge2, uRippleHue2, disp, flashCol, flashAmt);
          pos += disp * 0.5;

          float tw = 0.78 + 0.22 * sin(uTime * 2.4 + aPhase * 5.0);
          vColor = aColor * (tw + uAudioEnergy * 0.22) + flashCol * 0.8;

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aSize * (0.95 + flashAmt * 0.4) * uPixelRatio * (32.0 / max(-mvPos.z, 1.0));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float edge = smoothstep(0.5, 0.24, d);
          gl_FragColor = vec4(vColor, edge * 0.86);
        }
      `
    });
    this.materials.push(this.giftsMat);
    this.group.add(new THREE.Points(giftGeo, this.giftsMat));

    // Luminous ceremonial magic aura wreath circling the base
    const ringCount = 900;
    const rPos = new Float32Array(ringCount * 3);
    const rCol = new Float32Array(ringCount * 3);
    const rSize = new Float32Array(ringCount);
    const rPhase = new Float32Array(ringCount);
    const goldCol = new THREE.Color('#ffd166');
    const cyanCol = new THREE.Color('#5ce1ff');

    for (let j = 0; j < ringCount; j++) {
      const angle = (j / ringCount) * Math.PI * 2 + Math.random() * 0.05;
      const ringBand = j % 3 === 0 ? 4.05 : 3.42;
      const r = ringBand + Math.sin(angle * 6.0) * 0.16 + (Math.random() - 0.5) * 0.22;
      rPos[j * 3] = Math.cos(angle) * r;
      rPos[j * 3 + 1] = 0.08 + Math.random() * 0.12;
      rPos[j * 3 + 2] = Math.sin(angle) * r;

      const c = j % 3 === 0 ? cyanCol : goldCol;
      rCol[j * 3] = c.r;
      rCol[j * 3 + 1] = c.g;
      rCol[j * 3 + 2] = c.b;
      rSize[j] = 1.2 + Math.random() * 1.4;
      rPhase[j] = angle;
    }

    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    ringGeo.setAttribute('aColor', new THREE.BufferAttribute(rCol, 3));
    ringGeo.setAttribute('aSize', new THREE.BufferAttribute(rSize, 1));
    ringGeo.setAttribute('aPhase', new THREE.BufferAttribute(rPhase, 1));

    this.baseRingMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uAudioEnergy: { value: 0 }
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uAudioEnergy;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float tw = 0.55 + 0.45 * sin(uTime * 2.8 + aPhase * 6.0);
          vColor = aColor * (0.85 + uAudioEnergy * 0.35);
          vAlpha = 0.22 + tw * 0.26;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (30.0 / max(-mvPos.z, 1.0));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float edge = smoothstep(0.5, 0.30, d);
          float glow = exp(-d * d * 22.0) * edge;
          gl_FragColor = vec4(vColor, glow * vAlpha);
        }
      `
    });
    this.materials.push(this.baseRingMat);
    this.group.add(new THREE.Points(ringGeo, this.baseRingMat));
  }

  /** Layer 6: Delicate Rising Fairy Stardust */
  private buildRisingStardust(theme: SceneTheme): void {
    const count = 1200;
    const positions = new Float32Array(count * 3);
    const seedArr = new Float32Array(count * 3);
    const sizeArr = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 2.0 + Math.random() * 5.2;
      const y = Math.random() * 12.5;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(angle) * radius;

      seedArr[i * 3] = 0.35 + Math.random() * 0.70;
      seedArr[i * 3 + 1] = radius;
      seedArr[i * 3 + 2] = angle;
      sizeArr[i] = 1.1 + Math.random() * 1.6;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seedArr, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));

    this.dustMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uColorA: { value: theme.ribbonPrimary.clone() },
        uColorB: { value: theme.groundInner.clone() },
        uAudioEnergy: { value: 0 }
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        attribute float aSize;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uAudioEnergy;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float speed = aSeed.x;
          float baseR = aSeed.y;
          float baseAngle = aSeed.z;

          float y = mod(position.y + uTime * speed, 12.6);
          float h = y / 12.6;
          float r = baseR * (1.06 - h * 0.38) + sin(uTime * 1.1 + baseAngle * 3.0) * 0.3;
          float ang = baseAngle + uTime * (0.18 + speed * 0.12) + h * 1.5;

          vec3 pos = vec3(cos(ang) * r, y, sin(ang) * r);
          float fadeEdge = smoothstep(0.0, 0.14, h) * smoothstep(1.0, 0.78, h);
          float tw = 0.45 + 0.55 * sin(uTime * (3.2 + speed * 2.4) + baseAngle * 9.0);

          vColor = mix(uColorA, uColorB, fract(baseAngle * 1.73)) * (0.85 + uAudioEnergy * 0.35);
          vAlpha = fadeEdge * tw * 0.44;

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aSize * (0.75 + tw * 0.4) * uPixelRatio * (30.0 / max(-mvPos.z, 1.0));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float edge = smoothstep(0.5, 0.32, d);
          float glow = exp(-d * d * 24.0) * edge;
          gl_FragColor = vec4(vColor, glow * vAlpha);
        }
      `
    });

    this.materials.push(this.dustMat);
    this.group.add(new THREE.Points(geo, this.dustMat));
  }

  public update(
    elapsed: number,
    theme: SceneTheme,
    audio: AudioMetrics,
    ripples: RippleEvent[]
  ): void {
    this.starGroup.rotation.y = elapsed * 0.45;
    this.starGroup.position.y = 10.55 + Math.sin(elapsed * 1.8) * 0.07;
    const haloScale = 2.6 + Math.sin(elapsed * 2.4) * 0.22 + audio.energy * 0.55;
    this.starHaloSprite.scale.set(haloScale, haloScale, 1);
    (this.starHaloSprite.material as THREE.SpriteMaterial).color.copy(theme.starColor);
    (this.starHaloSprite.material as THREE.SpriteMaterial).opacity = THREE.MathUtils.lerp(0.44, 0.28, theme.dayMix);

    this.foliageMat.uniforms.uTime.value = elapsed;
    this.foliageMat.uniforms.uInnerColor.value.copy(theme.foliageInner);
    this.foliageMat.uniforms.uOuterColor.value.copy(theme.foliageOuter);
    this.foliageMat.uniforms.uTipColor.value.copy(theme.foliageTip);
    this.foliageMat.uniforms.uDayMix.value = theme.dayMix;
    this.foliageMat.uniforms.uAudioBass.value = audio.bass;
    this.foliageMat.uniforms.uAudioTreble.value = audio.treble;

    this.ribbonMat.uniforms.uTime.value = elapsed;
    this.ribbonMat.uniforms.uPrimary.value.copy(theme.ribbonPrimary);
    this.ribbonMat.uniforms.uSecondary.value.copy(theme.ribbonSecondary);
    this.ribbonMat.uniforms.uDayMix.value = theme.dayMix;
    this.ribbonMat.uniforms.uAudioMid.value = audio.mid;
    this.ribbonMat.uniforms.uAudioTreble.value = audio.treble;

    this.baubleMat.uniforms.uTime.value = elapsed;
    this.baubleMat.uniforms.uDayMix.value = theme.dayMix;
    this.baubleMat.uniforms.uAudioBass.value = audio.bass;
    this.baubleMat.uniforms.uAudioTreble.value = audio.treble;

    this.sparkleMat.uniforms.uTime.value = elapsed;
    this.sparkleMat.uniforms.uDayMix.value = theme.dayMix;
    this.sparkleMat.uniforms.uAudioBass.value = audio.bass;
    this.sparkleMat.uniforms.uAudioTreble.value = audio.treble;

    this.starMat.uniforms.uTime.value = elapsed;
    this.starMat.uniforms.uStarColor.value.copy(theme.starColor);
    this.starMat.uniforms.uAudioEnergy.value = audio.energy;
    this.starMat.uniforms.uAudioTreble.value = audio.treble;

    this.giftsMat.uniforms.uTime.value = elapsed;
    this.giftsMat.uniforms.uDayMix.value = theme.dayMix;
    this.giftsMat.uniforms.uAudioEnergy.value = audio.energy;

    this.baseRingMat.uniforms.uTime.value = elapsed;
    this.baseRingMat.uniforms.uAudioEnergy.value = audio.energy;

    this.dustMat.uniforms.uTime.value = elapsed;
    this.dustMat.uniforms.uColorA.value.copy(theme.ribbonPrimary);
    this.dustMat.uniforms.uColorB.value.copy(theme.groundInner);
    this.dustMat.uniforms.uAudioEnergy.value = audio.energy;

    const rippleMats = [this.foliageMat, this.ribbonMat, this.baubleMat, this.sparkleMat, this.giftsMat];
    for (let i = 0; i < MAX_RIPPLES; i++) {
      const r = ripples[i];
      const age = r ? elapsed - r.startTime : 99;
      for (const m of rippleMats) {
        if (r) {
          m.uniforms[`uRippleOrigin${i}`].value.set(r.origin[0], r.origin[1], r.origin[2]);
          m.uniforms[`uRippleAge${i}`].value = age;
          m.uniforms[`uRippleHue${i}`].value = r.hueShift;
        } else {
          m.uniforms[`uRippleAge${i}`].value = 99;
        }
      }
    }
  }

  public setPixelRatio(dpr: number): void {
    for (const m of this.materials) {
      if (m.uniforms.uPixelRatio) {
        m.uniforms.uPixelRatio.value = dpr;
      }
    }
  }
}
