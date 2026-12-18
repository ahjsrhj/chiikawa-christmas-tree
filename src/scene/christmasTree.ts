import * as THREE from 'three';
import { AudioMetrics, RippleEvent } from '../types';
import { SceneTheme } from './themes';

const MAX_RIPPLES = 3;

// Shared GLSL snippet for 3D shockwave ripple displacement + prismatic flash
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
    float band = exp(-(dDiff * dDiff) * 1.45);
    float decay = exp(-age * 1.45) * smoothstep(0.0, 0.06, age);
    float strength = band * decay;
    vec3 dir = normalize(pos - origin + vec3(0.0001, 0.02, 0.0001));
    disp += dir * strength * 0.58;
    vec3 rCol = mix(vec3(1.0, 0.92, 0.65), hsv2rgb(vec3(fract(hue + dist * 0.09), 0.72, 1.0)), 0.55);
    flashCol += rCol * strength * 1.5;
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

/** Evaluates the sculpted branch envelope radius at height h (0..1) and angle theta */
function treeEnvelopeRadius(h: number, theta: number): { radius: number; tierFrac: number; lobe: number } {
  const tiers = 8.0;
  const tierPos = h * tiers;
  const tierIndex = Math.floor(tierPos);
  const tierFrac = tierPos - tierIndex; // 0 at bottom of tier, 1 at top of tier

  const baseCone = 3.72 * Math.pow(Math.max(0.0, 1.0 - h * 0.985), 0.86);
  const tierFlare = 1.0 + 0.25 * Math.pow(1.0 - tierFrac, 1.35) * (1.0 - h * 0.35);

  const boughCount = Math.max(5, Math.round(13 - tierIndex * 0.95));
  const lobeAngle = theta * boughCount + tierIndex * 1.37;
  const lobe = 1.0 + 0.145 * Math.cos(lobeAngle) * (1.0 - h * 0.25);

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
  private ornamentMat!: THREE.ShaderMaterial;
  private starMat!: THREE.ShaderMaterial;
  private giftsMat!: THREE.ShaderMaterial;
  private dustMat!: THREE.ShaderMaterial;
  private starGroup = new THREE.Group();
  private starHaloSprite!: THREE.Sprite;

  public readonly treeHeight = 10.4;
  public readonly hitMesh: THREE.Mesh;

  constructor(initialTheme: SceneTheme) {
    this.buildFoliage(initialTheme);
    this.buildRibbons(initialTheme);
    this.buildOrnaments(initialTheme);
    this.buildStarTopper(initialTheme);
    this.buildGiftsAndBaseRing(initialTheme);
    this.buildRisingStardust(initialTheme);

    // Invisible cone proxy for accurate 3D raycasting when tapping the tree
    const hitGeo = new THREE.ConeGeometry(4.0, 10.8, 16);
    hitGeo.translate(0, 5.4, 0);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.hitMesh = new THREE.Mesh(hitGeo, hitMat);
    this.group.add(this.hitMesh);
  }

  private buildFoliage(theme: SceneTheme): void {
    const foliageCount = 24000;
    const trunkCount = 2000;
    const total = foliageCount + trunkCount;

    const positions = new Float32Array(total * 3);
    const radialArr = new Float32Array(total);
    const heightArr = new Float32Array(total);
    const sizeArr = new Float32Array(total);
    const phaseArr = new Float32Array(total);
    const kindArr = new Float32Array(total); // 0 = foliage, 1 = frosted tip, 2 = warm trunk/core

    // Sculpted evergreen boughs
    for (let i = 0; i < foliageCount; i++) {
      // Slightly denser near middle/bottom for visual richness
      const h = 1.0 - Math.pow(Math.random(), 0.72);
      const theta = Math.random() * Math.PI * 2;
      const env = treeEnvelopeRadius(h, theta);

      // Bias particles toward the outer lush canopy shell while keeping volumetric depth
      const u = Math.random();
      const radialFrac = u < 0.76 ? 0.55 + 0.45 * Math.pow(Math.random(), 0.45) : Math.random() * 0.62;
      const r = env.radius * radialFrac;

      // Natural conifer droop on outer branch tips
      const droop = 0.34 * Math.pow(radialFrac, 1.75) * (1.0 - h * 0.45);
      const jitterY = (Math.random() - 0.5) * 0.16;
      const y = 0.85 + h * 9.35 - droop + jitterY;

      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.max(0.32, y);
      positions[i * 3 + 2] = Math.sin(theta) * r;

      radialArr[i] = radialFrac;
      heightArr[i] = h;
      phaseArr[i] = Math.random() * Math.PI * 2;

      const isTip = radialFrac > 0.86 && Math.random() > 0.38;
      kindArr[i] = isTip ? 1.0 : 0.0;
      sizeArr[i] = isTip ? 2.6 + Math.random() * 2.8 : 2.2 + Math.random() * 2.5;
    }

    // Luminous warm golden-amber trunk & inner core column
    for (let j = 0; j < trunkCount; j++) {
      const i = foliageCount + j;
      const isBaseTrunk = j < 1100;
      const theta = Math.random() * Math.PI * 2;
      if (isBaseTrunk) {
        const t = Math.random();
        const r = (0.48 - t * 0.16) * (0.45 + 0.55 * Math.random());
        const y = t * 1.45;
        positions[i * 3] = Math.cos(theta) * r;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = Math.sin(theta) * r;
        heightArr[i] = t * 0.12;
      } else {
        const h = Math.random() * 0.88;
        const r = (0.55 * (1.0 - h * 0.78)) * Math.sqrt(Math.random());
        positions[i * 3] = Math.cos(theta) * r;
        positions[i * 3 + 1] = 1.0 + h * 8.4;
        positions[i * 3 + 2] = Math.sin(theta) * r;
        heightArr[i] = h;
      }
      radialArr[i] = 0.0;
      phaseArr[i] = Math.random() * Math.PI * 2;
      kindArr[i] = 2.0;
      sizeArr[i] = 2.4 + Math.random() * 2.2;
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

          // Gentle organic winter breeze sway (stronger higher up & on outer tips)
          float swayAmt = (0.04 + aHeight * 0.12) * (0.35 + aRadial * 0.65);
          pos.x += sin(uTime * 0.95 + aHeight * 4.0 + aPhase) * swayAmt;
          pos.z += cos(uTime * 0.82 + aHeight * 3.5 + aPhase) * swayAmt;
          pos.y += sin(uTime * 1.4 + aPhase * 2.0) * 0.025;

          // Subtle musical breathing
          float breath = 1.0 + uAudioBass * 0.032 * aRadial;
          pos.xz *= breath;

          // 3D Tap Shockwave Ripples
          vec3 disp = vec3(0.0);
          vec3 flashCol = vec3(0.0);
          float flashAmt = 0.0;
          applySingleRipple(pos, uRippleOrigin0, uRippleAge0, uRippleHue0, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin1, uRippleAge1, uRippleHue1, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin2, uRippleAge2, uRippleHue2, disp, flashCol, flashAmt);
          pos += disp;

          // Foliage color sculpting
          float twinkle = 0.55 + 0.45 * sin(uTime * (2.1 + fract(aPhase) * 2.4) + aPhase * 6.28);
          vec3 col;
          if (aKind > 1.5) {
            // Warm golden-amber trunk / heart glow
            col = mix(vec3(0.42, 0.24, 0.11), vec3(1.0, 0.72, 0.34), 0.35 + 0.45 * twinkle);
            vAlpha = mix(0.75, 0.92, uDayMix);
            vSparkle = 0.15;
          } else if (aKind > 0.5) {
            // Frosted luminous branch tips
            col = mix(uOuterColor, uTipColor, 0.55 + 0.45 * twinkle);
            // Boost shimmer on tips for bloom in night/snow, sunlit sheen in day
            float boost = mix(1.38, 1.15, uDayMix) + uAudioTreble * 0.45;
            col *= boost;
            vAlpha = mix(0.86, 0.94, uDayMix);
            vSparkle = 0.85 * twinkle;
          } else {
            // Rich tiered pine body
            col = mix(uInnerColor, uOuterColor, smoothstep(0.12, 0.95, aRadial));
            // Subtle sunlit top highlight in Sunny mode
            col += vec3(0.08, 0.16, 0.06) * aHeight * uDayMix;
            col *= mix(1.08, 0.95, uDayMix) + twinkle * 0.18;
            vAlpha = mix(0.72, 0.92, uDayMix);
            vSparkle = 0.18 * twinkle;
          }

          // Add shockwave iridescence
          col += flashCol * 1.25;
          vColor = col;

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          float pulseSize = 1.0 + flashAmt * 0.85 + (aKind > 0.5 ? uAudioTreble * 0.25 : 0.0);
          gl_PointSize = aSize * pulseSize * uPixelRatio * (52.0 / max(-mvPos.z, 1.0));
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

          float soft = smoothstep(0.5, 0.05, d);
          float core = exp(-d * d * 18.0);
          // Delicate star glint on frosted tips
          float crossRay = (exp(-abs(uv.x) * 20.0) * exp(-abs(uv.y) * 5.0)
                          + exp(-abs(uv.y) * 20.0) * exp(-abs(uv.x) * 5.0)) * vSparkle;

          vec3 finalCol = vColor + vec3(1.0, 0.98, 0.9) * (core * 0.35 + crossRay * 0.65);
          float alpha = clamp((soft * 0.88 + crossRay * 0.45) * vAlpha, 0.0, 1.0);
          gl_FragColor = vec4(finalCol, alpha);
        }
      `
    });

    this.materials.push(this.foliageMat);
    this.group.add(new THREE.Points(geo, this.foliageMat));
  }

  private buildRibbons(theme: SceneTheme): void {
    const count = 6000;
    const positions = new Float32Array(count * 3);
    const progressArr = new Float32Array(count);
    const strandArr = new Float32Array(count);
    const sizeArr = new Float32Array(count);
    const phaseArr = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const strand = i % 2; // Dual intertwined golden/rose-ice ribbons
      const t = Math.random(); // 0 at base -> 1 at crown
      const turns = 4.6;
      const theta = t * Math.PI * 2 * turns + strand * Math.PI;
      const env = treeEnvelopeRadius(t, theta);

      // Ribbon width & gentle silky flutter thickness
      const ribbonOffset = (Math.random() - 0.5) * (0.28 * (1.0 - t * 0.45));
      const radialOffset = 0.16 + Math.random() * 0.14;
      const r = env.radius * 0.98 + radialOffset;
      const y = 0.85 + t * 9.35 + ribbonOffset;

      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(theta) * r;

      progressArr[i] = t;
      strandArr[i] = strand;
      sizeArr[i] = 2.0 + Math.random() * 2.8;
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

          // Subtle helical ribbon breathing & wave
          float wave = sin(uTime * 1.8 - aProgress * 12.0 + aPhase) * 0.055;
          vec2 radialDir = normalize(pos.xz + vec2(0.0001));
          pos.xz += radialDir * (wave + uAudioMid * 0.08);
          pos.y += cos(uTime * 1.4 - aProgress * 9.0 + aPhase) * 0.04;

          // Ripple interaction
          vec3 disp = vec3(0.0);
          vec3 flashCol = vec3(0.0);
          float flashAmt = 0.0;
          applySingleRipple(pos, uRippleOrigin0, uRippleAge0, uRippleHue0, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin1, uRippleAge1, uRippleHue1, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin2, uRippleAge2, uRippleHue2, disp, flashCol, flashAmt);
          pos += disp * 1.25;

          // Racing luminous energy waves climbing up the spiral ribbons!
          float flow1 = pow(max(0.0, 0.5 + 0.5 * sin(aProgress * 22.0 - uTime * 3.8 + aStrand * 3.14)), 5.0);
          float flow2 = pow(max(0.0, 0.5 + 0.5 * sin(aProgress * 9.0 - uTime * 2.1)), 3.0);
          float shimmer = 0.65 + 0.35 * sin(uTime * 4.5 + aPhase * 8.0);

          vec3 baseCol = aStrand < 0.5 ? uPrimary : mix(uPrimary, uSecondary, 0.72);
          vec3 hotCol = vec3(1.0, 0.98, 0.90);
          vec3 col = mix(baseCol, hotCol, flow1 * 0.65 + uAudioTreble * 0.25);

          float intensity = (0.75 + flow1 * 1.15 + flow2 * 0.4 + uAudioMid * 0.65) * shimmer;
          // Keep rich and bright without blowing out sunny sky
          intensity *= mix(1.05, 0.78, uDayMix);
          vColor = col * intensity + flashCol * 1.3;
          vAlpha = clamp(0.68 + flow1 * 0.32 + flashAmt * 0.4, 0.0, 1.0);

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          float sz = aSize * (0.85 + flow1 * 0.65 + uAudioTreble * 0.35 + flashAmt * 0.75);
          gl_PointSize = sz * uPixelRatio * (52.0 / max(-mvPos.z, 1.0));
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
          float core = exp(-d * d * 20.0);
          float halo = exp(-d * d * 5.5) * 0.45;
          gl_FragColor = vec4(vColor, (core + halo) * vAlpha);
        }
      `
    });

    this.materials.push(this.ribbonMat);
    this.group.add(new THREE.Points(geo, this.ribbonMat));
  }

  private buildOrnaments(theme: SceneTheme): void {
    const count = 4400;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizeArr = new Float32Array(count);
    const phaseArr = new Float32Array(count);
    const typeArr = new Float32Array(count); // 0 = jewel bokeh bauble, 1 = 4-point diffraction diamond sparkle

    const jewelPalette = [
      new THREE.Color('#ff2f5b'), // Ruby
      new THREE.Color('#ffd35c'), // Champagne Gold
      new THREE.Color('#38dcff'), // Ice Sapphire
      new THREE.Color('#fff5e6'), // Pearl Diamond
      new THREE.Color('#ff79c6'), // Rose Quartz
      new THREE.Color('#ff9436')  // Warm Amber
    ];

    for (let i = 0; i < count; i++) {
      const h = 0.03 + Math.pow(Math.random(), 0.78) * 0.93;
      const theta = Math.random() * Math.PI * 2;
      const env = treeEnvelopeRadius(h, theta);

      // Place ornaments right near the lush bough tips
      const radialFrac = 0.84 + Math.random() * 0.22;
      const r = env.radius * radialFrac;
      const droop = 0.34 * Math.pow(Math.min(radialFrac, 1.0), 1.75) * (1.0 - h * 0.45);
      const y = 0.85 + h * 9.35 - droop + (Math.random() - 0.5) * 0.14;

      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.max(0.45, y);
      positions[i * 3 + 2] = Math.sin(theta) * r;

      const isSparkle = Math.random() > 0.42;
      typeArr[i] = isSparkle ? 1.0 : 0.0;

      const col = isSparkle && Math.random() > 0.45
        ? jewelPalette[Math.random() > 0.5 ? 1 : 3]
        : jewelPalette[Math.floor(Math.random() * jewelPalette.length)];
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;

      sizeArr[i] = isSparkle ? 3.5 + Math.random() * 4.5 : 4.2 + Math.random() * 4.2;
      phaseArr[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));
    geo.setAttribute('aType', new THREE.BufferAttribute(typeArr, 1));

    this.ornamentMat = new THREE.ShaderMaterial({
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
        attribute float aType;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uDayMix;
        uniform float uAudioBass;
        uniform float uAudioTreble;

        ${RIPPLE_UNIFORMS_GLSL}

        varying vec3 vColor;
        varying float vType;
        varying float vTwinkle;
        varying float vPhase;

        void main() {
          vec3 pos = position;
          float h = clamp(pos.y / 10.0, 0.0, 1.0);
          float swayAmt = 0.04 + h * 0.11;
          pos.x += sin(uTime * 0.95 + h * 4.0 + aPhase) * swayAmt;
          pos.z += cos(uTime * 0.82 + h * 3.5 + aPhase) * swayAmt;
          pos.xz *= (1.0 + uAudioBass * 0.032);

          vec3 disp = vec3(0.0);
          vec3 flashCol = vec3(0.0);
          float flashAmt = 0.0;
          applySingleRipple(pos, uRippleOrigin0, uRippleAge0, uRippleHue0, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin1, uRippleAge1, uRippleHue1, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin2, uRippleAge2, uRippleHue2, disp, flashCol, flashAmt);
          pos += disp * 1.15;

          float speed = aType > 0.5 ? (2.8 + fract(aPhase * 3.1) * 3.2) : (1.5 + fract(aPhase * 2.3) * 1.8);
          float tw = 0.35 + 0.65 * pow(max(0.0, 0.5 + 0.5 * sin(uTime * speed + aPhase * 12.0)), 2.0);
          tw = clamp(tw + uAudioTreble * 0.55 + flashAmt * 0.9, 0.15, 2.0);

          vColor = aColor * mix(1.35, 1.0, uDayMix) + flashCol * 1.25;
          vType = aType;
          vTwinkle = tw;
          vPhase = aPhase;

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          float sz = aSize * (0.78 + tw * 0.42 + uAudioBass * 0.25);
          gl_PointSize = sz * uPixelRatio * (52.0 / max(-mvPos.z, 1.0));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vType;
        varying float vTwinkle;
        varying float vPhase;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          if (vType > 0.5) {
            // Crisp 4-point diffraction starlight sparkle!
            float core = exp(-d * d * 36.0);
            float hRay = exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 4.8);
            float vRay = exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 4.8);
            // Subtle diagonal glints
            vec2 ruv = vec2(uv.x + uv.y, uv.x - uv.y) * 0.7071;
            float dRay = (exp(-abs(ruv.y) * 36.0) * exp(-abs(ruv.x) * 9.0)
                        + exp(-abs(ruv.x) * 36.0) * exp(-abs(ruv.y) * 9.0)) * 0.4;
            float star = core * 1.4 + (hRay + vRay) * 0.85 + dRay;
            vec3 col = mix(vColor, vec3(1.0, 0.99, 0.94), clamp(core * 0.85, 0.0, 1.0));
            gl_FragColor = vec4(col * vTwinkle, clamp(star * 0.95, 0.0, 1.0));
          } else {
            // Glowing luxury crystal bokeh bauble with specular glint
            float orb = smoothstep(0.46, 0.12, d);
            float dr = d - 0.28;
            float ring = exp(-(dr * dr) * 95.0) * 0.35;
            float spec = exp(-length(uv - vec2(-0.11, -0.11)) * 16.0);
            vec3 col = vColor * (0.8 + orb * 0.55) + vec3(1.0) * (spec * 1.15 + ring * 0.5);
            float alpha = clamp((orb * 0.75 + ring + spec * 0.5) * min(vTwinkle, 1.25), 0.0, 1.0);
            gl_FragColor = vec4(col, alpha);
          }
        }
      `
    });

    this.materials.push(this.ornamentMat);
    this.group.add(new THREE.Points(geo, this.ornamentMat));
  }

  private buildStarTopper(theme: SceneTheme): void {
    this.starGroup.position.set(0, 10.62, 0);
    this.group.add(this.starGroup);

    const starCount = 1900;
    const ringCount = 900;
    const total = starCount + ringCount;
    const positions = new Float32Array(total * 3);
    const sizeArr = new Float32Array(total);
    const phaseArr = new Float32Array(total);
    const kindArr = new Float32Array(total); // 0 = core star, 1 = orbiting crystal ring

    // Sculpted 3D 8-pointed crystalline Bethlehem Star
    const spikes: THREE.Vector3[] = [
      // 4 major vertical/horizontal axis points
      new THREE.Vector3(0, 1.25, 0),
      new THREE.Vector3(0, -0.95, 0),
      new THREE.Vector3(1.0, 0, 0),
      new THREE.Vector3(-1.0, 0, 0),
      new THREE.Vector3(0, 0, 1.0),
      new THREE.Vector3(0, 0, -1.0),
      // 8 diagonal crystalline rays
      new THREE.Vector3(0.68, 0.68, 0),
      new THREE.Vector3(-0.68, 0.68, 0),
      new THREE.Vector3(0.68, -0.68, 0),
      new THREE.Vector3(-0.68, -0.68, 0),
      new THREE.Vector3(0, 0.68, 0.68),
      new THREE.Vector3(0, 0.68, -0.68),
      new THREE.Vector3(0, -0.68, 0.68),
      new THREE.Vector3(0, -0.68, -0.68)
    ];

    for (let i = 0; i < starCount; i++) {
      const spike = spikes[i % spikes.length];
      const t = Math.pow(Math.random(), 0.72); // 0 at center, 1 at tip
      const thickness = (1.0 - t) * 0.24;
      const jitter = new THREE.Vector3(
        (Math.random() - 0.5) * thickness,
        (Math.random() - 0.5) * thickness,
        (Math.random() - 0.5) * thickness
      );
      const p = spike.clone().multiplyScalar(t).add(jitter);
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z;

      sizeArr[i] = 2.6 + (1.0 - t) * 3.2 + Math.random() * 2.0;
      phaseArr[i] = Math.random() * Math.PI * 2;
      kindArr[i] = 0.0;
    }

    // Dual tilted Saturn-like orbiting stardust rings around the star topper
    for (let j = 0; j < ringCount; j++) {
      const i = starCount + j;
      const ringIdx = j % 2;
      const angle = Math.random() * Math.PI * 2;
      const radius = (ringIdx === 0 ? 1.28 : 1.56) + (Math.random() - 0.5) * 0.14;
      const p = new THREE.Vector3(Math.cos(angle) * radius, (Math.random() - 0.5) * 0.07, Math.sin(angle) * radius);
      if (ringIdx === 0) {
        p.applyAxisAngle(new THREE.Vector3(1, 0, 0.4).normalize(), 0.55);
      } else {
        p.applyAxisAngle(new THREE.Vector3(-0.6, 0, 1).normalize(), -0.62);
      }
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z;

      sizeArr[i] = 1.6 + Math.random() * 2.2;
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
          float pulse = 1.0 + sin(uTime * 2.6) * 0.04 + uAudioEnergy * 0.14;
          if (aKind < 0.5) {
            pos *= pulse;
          } else {
            // Orbiting dust shimmer
            float c = cos(uTime * 0.65);
            float s = sin(uTime * 0.65);
            pos.xz = mat2(c, -s, s, c) * pos.xz;
          }

          float tw = 0.65 + 0.35 * sin(uTime * 5.2 + aPhase * 8.0);
          vKind = aKind;
          vGlow = tw * (1.0 + uAudioTreble * 0.6);

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aSize * (0.85 + tw * 0.35 + uAudioEnergy * 0.25) * uPixelRatio * (52.0 / max(-mvPos.z, 1.0));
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

          float core = exp(-d * d * 24.0);
          float ray = (exp(-abs(uv.x) * 24.0) * exp(-abs(uv.y) * 5.5)
                     + exp(-abs(uv.y) * 24.0) * exp(-abs(uv.x) * 5.5)) * (vKind < 0.5 ? 0.75 : 0.3);
          vec3 col = mix(uStarColor, vec3(1.0, 1.0, 0.98), clamp(core * 0.85, 0.0, 1.0));
          float boost = vKind < 0.5 ? 1.55 : 1.05;
          gl_FragColor = vec4(col * boost * vGlow, clamp(core + ray, 0.0, 1.0));
        }
      `
    });

    this.materials.push(this.starMat);
    this.starGroup.add(new THREE.Points(geo, this.starMat));

    // Volumetric radiant star-halo billboard behind the crown star
    const haloTex = this.createStarHaloTexture();
    const spriteMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: theme.starColor.clone(),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.starHaloSprite = new THREE.Sprite(spriteMat);
    this.starHaloSprite.scale.set(4.8, 4.8, 1);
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

    // Soft radial golden glow
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
    grad.addColorStop(0.0, 'rgba(255, 255, 245, 0.95)');
    grad.addColorStop(0.18, 'rgba(255, 232, 165, 0.52)');
    grad.addColorStop(0.45, 'rgba(255, 198, 105, 0.14)');
    grad.addColorStop(1.0, 'rgba(255, 180, 90, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Crisp crepuscular 4-point star flare beams
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 4);
      const len = i % 2 === 0 ? cx * 0.96 : cx * 0.62;
      const width = i % 2 === 0 ? 5.5 : 3.2;
      const g = ctx.createLinearGradient(-len, 0, len, 0);
      g.addColorStop(0.0, 'rgba(255, 240, 190, 0.0)');
      g.addColorStop(0.5, 'rgba(255, 252, 235, 0.72)');
      g.addColorStop(1.0, 'rgba(255, 240, 190, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(-len, -width / 2, len * 2, width);
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  private buildGiftsAndBaseRing(theme: SceneTheme): void {
    const giftSpecs = [
      { x: 1.55, z: 1.25, w: 0.92, h: 0.78, d: 0.92, rot: 0.35, boxCol: '#ff2e55', ribCol: '#ffd966' },
      { x: -1.65, z: 1.15, w: 1.05, h: 0.68, d: 0.85, rot: -0.48, boxCol: '#2998ff', ribCol: '#fff3c4' },
      { x: 0.25, z: 1.92, w: 0.76, h: 0.62, d: 0.76, rot: 0.18, boxCol: '#ffb732', ribCol: '#ff3b6b' },
      { x: -1.45, z: -1.35, w: 0.96, h: 0.85, d: 0.96, rot: 0.72, boxCol: '#d946ef', ribCol: '#ffe699' },
      { x: 1.62, z: -1.28, w: 0.86, h: 0.66, d: 0.82, rot: -0.25, boxCol: '#14b886', ribCol: '#ffd86b' },
      { x: -0.35, z: -1.85, w: 0.78, h: 0.56, d: 0.78, rot: 0.52, boxCol: '#ff5e7e', ribCol: '#a5f3fc' },
      { x: 2.35, z: 0.12, w: 0.68, h: 0.52, d: 0.68, rot: 0.95, boxCol: '#ffd166', ribCol: '#ffffff' }
    ];

    const perGift = 340;
    const ringCount = 1100;
    const total = giftSpecs.length * perGift + ringCount;

    const positions = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);
    const sizeArr = new Float32Array(total);
    const phaseArr = new Float32Array(total);

    let idx = 0;
    for (const g of giftSpecs) {
      const boxColor = new THREE.Color(g.boxCol);
      const ribColor = new THREE.Color(g.ribCol);
      const cosR = Math.cos(g.rot);
      const sinR = Math.sin(g.rot);

      for (let k = 0; k < perGift; k++) {
        let lx = 0, ly = 0, lz = 0;
        let isRibbon = false;

        if (k < 48) {
          // Glowing ribbon bow on top!
          const t = (k / 48) * Math.PI * 2;
          const loop = Math.sin(2 * t) * 0.24;
          lx = Math.cos(t) * loop;
          lz = Math.sin(t) * loop;
          ly = g.h + Math.abs(Math.sin(2 * t)) * 0.16;
          isRibbon = true;
        } else if (k < 115) {
          // Crossed ribbon stripes across faces
          isRibbon = true;
          const axis = k % 2 === 0;
          const s = Math.random();
          if (s < 0.35) {
            // Top stripe
            lx = axis ? (Math.random() - 0.5) * 0.12 : (Math.random() - 0.5) * g.w;
            lz = axis ? (Math.random() - 0.5) * g.d : (Math.random() - 0.5) * 0.12;
            ly = g.h + 0.01;
          } else {
            // Vertical side stripes
            const sign = Math.random() > 0.5 ? 1 : -1;
            lx = axis ? (Math.random() - 0.5) * 0.12 : sign * g.w * 0.505;
            lz = axis ? sign * g.d * 0.505 : (Math.random() - 0.5) * 0.12;
            ly = Math.random() * g.h;
          }
        } else {
          // Box faces & crisp edges
          const face = Math.floor(Math.random() * 5); // 4 sides + top
          const u = (Math.random() - 0.5);
          const v = (Math.random() - 0.5);
          if (face === 0) { lx = u * g.w; ly = g.h; lz = v * g.d; }
          else if (face === 1) { lx = g.w * 0.5; ly = (v + 0.5) * g.h; lz = u * g.d; }
          else if (face === 2) { lx = -g.w * 0.5; ly = (v + 0.5) * g.h; lz = u * g.d; }
          else if (face === 3) { lx = u * g.w; ly = (v + 0.5) * g.h; lz = g.d * 0.5; }
          else { lx = u * g.w; ly = (v + 0.5) * g.h; lz = -g.d * 0.5; }
        }

        const wx = g.x + lx * cosR - lz * sinR;
        const wz = g.z + lx * sinR + lz * cosR;
        positions[idx * 3] = wx;
        positions[idx * 3 + 1] = ly + 0.04;
        positions[idx * 3 + 2] = wz;

        const c = isRibbon ? ribColor : boxColor;
        colors[idx * 3] = c.r;
        colors[idx * 3 + 1] = c.g;
        colors[idx * 3 + 2] = c.b;
        sizeArr[idx] = isRibbon ? 2.8 + Math.random() * 1.6 : 2.0 + Math.random() * 1.5;
        phaseArr[idx] = Math.random() * Math.PI * 2;
        idx++;
      }
    }

    // Luminous ceremonial magic aura wreath circling the base
    const goldCol = new THREE.Color('#ffd56b');
    const cyanCol = new THREE.Color('#6ae2ff');
    for (let j = 0; j < ringCount; j++) {
      const angle = (j / ringCount) * Math.PI * 2 + Math.random() * 0.05;
      const ringBand = j % 3 === 0 ? 3.85 : 3.25;
      const r = ringBand + Math.sin(angle * 6.0) * 0.18 + (Math.random() - 0.5) * 0.25;
      positions[idx * 3] = Math.cos(angle) * r;
      positions[idx * 3 + 1] = 0.08 + Math.random() * 0.14;
      positions[idx * 3 + 2] = Math.sin(angle) * r;

      const c = j % 3 === 0 ? cyanCol : goldCol;
      colors[idx * 3] = c.r;
      colors[idx * 3 + 1] = c.g;
      colors[idx * 3 + 2] = c.b;
      sizeArr[idx] = 2.0 + Math.random() * 2.2;
      phaseArr[idx] = angle;
      idx++;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));

    this.giftsMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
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
        varying float vAlpha;

        void main() {
          vec3 pos = position;
          vec3 disp = vec3(0.0);
          vec3 flashCol = vec3(0.0);
          float flashAmt = 0.0;
          applySingleRipple(pos, uRippleOrigin0, uRippleAge0, uRippleHue0, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin1, uRippleAge1, uRippleHue1, disp, flashCol, flashAmt);
          applySingleRipple(pos, uRippleOrigin2, uRippleAge2, uRippleHue2, disp, flashCol, flashAmt);
          pos += disp * 0.6;

          float tw = 0.72 + 0.28 * sin(uTime * 2.6 + aPhase * 5.0);
          vColor = aColor * mix(1.15, 0.92, uDayMix) * (tw + uAudioEnergy * 0.35) + flashCol;
          vAlpha = 0.85;

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aSize * (0.9 + uAudioEnergy * 0.25 + flashAmt * 0.6) * uPixelRatio * (52.0 / max(-mvPos.z, 1.0));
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
          float glow = exp(-d * d * 18.0);
          gl_FragColor = vec4(vColor, glow * vAlpha);
        }
      `
    });

    this.materials.push(this.giftsMat);
    this.group.add(new THREE.Points(geo, this.giftsMat));
  }

  private buildRisingStardust(theme: SceneTheme): void {
    const count = 2400;
    const positions = new Float32Array(count * 3);
    const seedArr = new Float32Array(count * 3); // x: speed, y: radius, z: angle
    const sizeArr = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 1.4 + Math.random() * 5.2;
      const y = Math.random() * 12.5;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(angle) * radius;

      seedArr[i * 3] = 0.35 + Math.random() * 0.75; // rise speed
      seedArr[i * 3 + 1] = radius;
      seedArr[i * 3 + 2] = angle;
      sizeArr[i] = 1.6 + Math.random() * 2.8;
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

          float y = mod(position.y + uTime * speed, 12.8);
          float h = y / 12.8;
          // Taper gently inward as stardust rises past the tree
          float r = baseR * (1.08 - h * 0.42) + sin(uTime * 1.1 + baseAngle * 3.0) * 0.32;
          float ang = baseAngle + uTime * (0.18 + speed * 0.14) + h * 1.6;

          vec3 pos = vec3(cos(ang) * r, y, sin(ang) * r);
          float fadeEdge = smoothstep(0.0, 0.12, h) * smoothstep(1.0, 0.78, h);
          float tw = 0.45 + 0.55 * sin(uTime * (3.2 + speed * 2.5) + baseAngle * 9.0);

          vColor = mix(uColorA, uColorB, fract(baseAngle * 1.73)) * (1.1 + uAudioEnergy * 0.55);
          vAlpha = fadeEdge * tw * 0.85;

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aSize * (0.7 + tw * 0.5) * uPixelRatio * (52.0 / max(-mvPos.z, 1.0));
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
          float glow = exp(-d * d * 22.0);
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
    // Rotate star topper gently with delicate hover
    this.starGroup.rotation.y = elapsed * 0.45;
    this.starGroup.position.y = 10.62 + Math.sin(elapsed * 1.8) * 0.08;
    const haloScale = 4.6 + Math.sin(elapsed * 2.4) * 0.35 + audio.energy * 1.25;
    this.starHaloSprite.scale.set(haloScale, haloScale, 1);
    (this.starHaloSprite.material as THREE.SpriteMaterial).color.copy(theme.starColor);
    (this.starHaloSprite.material as THREE.SpriteMaterial).opacity = THREE.MathUtils.lerp(0.88, 0.55, theme.dayMix);

    // Update foliage uniforms
    this.foliageMat.uniforms.uTime.value = elapsed;
    this.foliageMat.uniforms.uInnerColor.value.copy(theme.foliageInner);
    this.foliageMat.uniforms.uOuterColor.value.copy(theme.foliageOuter);
    this.foliageMat.uniforms.uTipColor.value.copy(theme.foliageTip);
    this.foliageMat.uniforms.uDayMix.value = theme.dayMix;
    this.foliageMat.uniforms.uAudioBass.value = audio.bass;
    this.foliageMat.uniforms.uAudioTreble.value = audio.treble;

    // Update ribbon uniforms
    this.ribbonMat.uniforms.uTime.value = elapsed;
    this.ribbonMat.uniforms.uPrimary.value.copy(theme.ribbonPrimary);
    this.ribbonMat.uniforms.uSecondary.value.copy(theme.ribbonSecondary);
    this.ribbonMat.uniforms.uDayMix.value = theme.dayMix;
    this.ribbonMat.uniforms.uAudioMid.value = audio.mid;
    this.ribbonMat.uniforms.uAudioTreble.value = audio.treble;

    // Update ornaments
    this.ornamentMat.uniforms.uTime.value = elapsed;
    this.ornamentMat.uniforms.uDayMix.value = theme.dayMix;
    this.ornamentMat.uniforms.uAudioBass.value = audio.bass;
    this.ornamentMat.uniforms.uAudioTreble.value = audio.treble;

    // Update star topper
    this.starMat.uniforms.uTime.value = elapsed;
    this.starMat.uniforms.uStarColor.value.copy(theme.starColor);
    this.starMat.uniforms.uAudioEnergy.value = audio.energy;
    this.starMat.uniforms.uAudioTreble.value = audio.treble;

    // Update gifts & dust
    this.giftsMat.uniforms.uTime.value = elapsed;
    this.giftsMat.uniforms.uDayMix.value = theme.dayMix;
    this.giftsMat.uniforms.uAudioEnergy.value = audio.energy;

    this.dustMat.uniforms.uTime.value = elapsed;
    this.dustMat.uniforms.uColorA.value.copy(theme.ribbonPrimary);
    this.dustMat.uniforms.uColorB.value.copy(theme.groundInner);
    this.dustMat.uniforms.uAudioEnergy.value = audio.energy;

    // Sync shockwave ripples across tree layers that support ripple uniforms
    const rippleMats = [this.foliageMat, this.ribbonMat, this.ornamentMat, this.giftsMat];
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
