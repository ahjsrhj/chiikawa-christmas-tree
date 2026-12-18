import * as THREE from 'three';
import { AudioMetrics } from '../types';
import { SceneTheme } from './themes';

export class GroundSystem {
  public readonly group = new THREE.Group();
  private floorMat: THREE.ShaderMaterial;
  private swirlMat: THREE.ShaderMaterial;

  constructor(initialTheme: SceneTheme) {
    // 1. Reflective Frost / Snowfield Ground Disc with Tree Glow Reflection
    const floorGeo = new THREE.CircleGeometry(52, 72);
    floorGeo.rotateX(-Math.PI / 2);

    this.floorMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uGlowColor: { value: initialTheme.floorGlowColor.clone() },
        uInnerColor: { value: initialTheme.groundInner.clone() },
        uRibbonColor: { value: initialTheme.ribbonPrimary.clone() },
        uDayMix: { value: initialTheme.dayMix },
        uAudioEnergy: { value: 0 }
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uGlowColor;
        uniform vec3 uInnerColor;
        uniform vec3 uRibbonColor;
        uniform float uDayMix;
        uniform float uAudioEnergy;

        varying vec3 vWorldPos;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        void main() {
          float r = length(vWorldPos.xz);
          float outerFade = smoothstep(46.0, 6.0, r);
          if (outerFade <= 0.001) discard;

          // Concentric subtle frost/energy ripples radiating beneath tree
          float dr1 = r - 4.2;
          float ring1 = exp(-(dr1 * dr1) * 0.45) * 0.35;
          float wave = 0.5 + 0.5 * sin(r * 2.2 - uTime * 1.45);
          float ripple = wave * exp(-r * 0.16) * 0.24;

          // Central warm golden reflection of the tree on ice/snow
          float centerGlow = exp(-r * r * 0.055) * (0.72 + uAudioEnergy * 0.28);

          // Tiny crystalline snow glints across the snowfield
          vec2 cell = floor(vWorldPos.xz * 4.5);
          float h = hash(cell);
          float sparkle = step(0.965, h) * pow(max(0.0, 0.5 + 0.5 * sin(uTime * 3.5 + h * 40.0)), 4.0) * exp(-r * 0.08);

          vec3 baseSnow = mix(uGlowColor * 0.38, vec3(0.84, 0.91, 0.98), uDayMix * 0.72);
          vec3 col = baseSnow
                   + uRibbonColor * centerGlow * mix(0.65, 0.28, uDayMix)
                   + uInnerColor * (ring1 + ripple) * mix(0.65, 0.22, uDayMix)
                   + vec3(1.0, 0.98, 0.92) * sparkle * 1.4;

          float alpha = outerFade * mix(0.55, 0.78, uDayMix);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });

    const floorMesh = new THREE.Mesh(floorGeo, this.floorMat);
    floorMesh.position.y = -0.02;
    this.group.add(floorMesh);

    // 2. Swirling Frost Galaxy & Luminous Snowdrift Particles (~7,800 particles)
    const count = 7800;
    const positions = new Float32Array(count * 3);
    const radiusArr = new Float32Array(count);
    const angleArr = new Float32Array(count);
    const sizeArr = new Float32Array(count);
    const phaseArr = new Float32Array(count);

    const arms = 5;
    for (let i = 0; i < count; i++) {
      const isSpiral = i < 5200;
      let r: number;
      let angle: number;
      let y: number;

      if (isSpiral) {
        const t = Math.pow(Math.random(), 1.35);
        r = 1.6 + t * 22.0;
        const arm = i % arms;
        const spiralTwist = r * 0.34;
        const spread = (Math.random() - 0.5) * (0.55 + t * 1.45);
        angle = (arm / arms) * Math.PI * 2 + spiralTwist + spread;
        y = 0.04 + Math.exp(-r * 0.14) * Math.random() * 0.42;
      } else {
        // Gentle billowing snowfield shimmer carpet
        r = 3.0 + Math.sqrt(Math.random()) * 27.0;
        angle = Math.random() * Math.PI * 2;
        y = 0.02 + Math.random() * 0.22;
      }

      positions[i * 3] = Math.cos(angle) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(angle) * r;

      radiusArr[i] = r;
      angleArr[i] = angle;
      sizeArr[i] = isSpiral ? 1.8 + Math.random() * 2.8 : 1.4 + Math.random() * 2.0;
      phaseArr[i] = Math.random() * Math.PI * 2;
    }

    const swirlGeo = new THREE.BufferGeometry();
    swirlGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    swirlGeo.setAttribute('aRadius', new THREE.BufferAttribute(radiusArr, 1));
    swirlGeo.setAttribute('aAngle', new THREE.BufferAttribute(angleArr, 1));
    swirlGeo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
    swirlGeo.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));

    this.swirlMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uInnerColor: { value: initialTheme.groundInner.clone() },
        uOuterColor: { value: initialTheme.groundOuter.clone() },
        uDayMix: { value: initialTheme.dayMix },
        uAudioBass: { value: 0 }
      },
      vertexShader: /* glsl */ `
        attribute float aRadius;
        attribute float aAngle;
        attribute float aSize;
        attribute float aPhase;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform vec3 uInnerColor;
        uniform vec3 uOuterColor;
        uniform float uDayMix;
        uniform float uAudioBass;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          // Graceful differential galaxy swirl around the tree base
          float angularVel = 0.085 / (1.0 + aRadius * 0.18);
          float ang = aAngle + uTime * angularVel;
          float waveY = sin(aRadius * 0.65 - uTime * 1.35 + aPhase) * 0.14 * exp(-aRadius * 0.06);

          vec3 pos = vec3(
            cos(ang) * aRadius,
            position.y + max(0.0, waveY) + uAudioBass * 0.18 * exp(-aRadius * 0.12),
            sin(ang) * aRadius
          );

          float normR = clamp((aRadius - 1.5) / 23.0, 0.0, 1.0);
          float tw = 0.45 + 0.55 * sin(uTime * 2.6 + aPhase * 8.0);
          vec3 col = mix(uInnerColor, uOuterColor, normR);
          vColor = col * mix(1.15, 0.85, uDayMix) * (0.75 + 0.45 * tw);
          vAlpha = (1.0 - smoothstep(0.68, 1.0, normR)) * (0.35 + 0.55 * tw);

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aSize * (0.75 + tw * 0.4) * uPixelRatio * (50.0 / max(-mvPos.z, 1.0));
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
          float glow = exp(-d * d * 20.0);
          gl_FragColor = vec4(vColor, glow * vAlpha);
        }
      `
    });

    this.group.add(new THREE.Points(swirlGeo, this.swirlMat));
  }

  public update(elapsed: number, theme: SceneTheme, audio: AudioMetrics): void {
    this.floorMat.uniforms.uTime.value = elapsed;
    this.floorMat.uniforms.uGlowColor.value.copy(theme.floorGlowColor);
    this.floorMat.uniforms.uInnerColor.value.copy(theme.groundInner);
    this.floorMat.uniforms.uRibbonColor.value.copy(theme.ribbonPrimary);
    this.floorMat.uniforms.uDayMix.value = theme.dayMix;
    this.floorMat.uniforms.uAudioEnergy.value = audio.energy;

    this.swirlMat.uniforms.uTime.value = elapsed;
    this.swirlMat.uniforms.uInnerColor.value.copy(theme.groundInner);
    this.swirlMat.uniforms.uOuterColor.value.copy(theme.groundOuter);
    this.swirlMat.uniforms.uDayMix.value = theme.dayMix;
    this.swirlMat.uniforms.uAudioBass.value = audio.bass;
  }

  public setPixelRatio(dpr: number): void {
    this.swirlMat.uniforms.uPixelRatio.value = dpr;
  }
}
