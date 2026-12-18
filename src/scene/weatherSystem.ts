import * as THREE from 'three';
import { SceneTheme } from './themes';

export class WeatherSystem {
  public readonly group = new THREE.Group();
  private material: THREE.ShaderMaterial;

  constructor(initialTheme: SceneTheme) {
    const count = 5600;
    const positions = new Float32Array(count * 3);
    const seedArr = new Float32Array(count * 4);
    const sizeArr = new Float32Array(count);

    const spreadXZ = 52;
    const heightY = 28;

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * spreadXZ;
      positions[i * 3 + 1] = Math.random() * heightY;
      positions[i * 3 + 2] = (Math.random() - 0.5) * spreadXZ;

      seedArr[i * 4] = 0.65 + Math.random() * 1.15;
      seedArr[i * 4 + 1] = 0.4 + Math.random() * 1.3;
      seedArr[i * 4 + 2] = Math.random() * Math.PI * 2;
      seedArr[i * 4 + 3] = Math.random();

      const isBokeh = Math.random() > 0.91;
      sizeArr[i] = isBokeh ? 3.5 + Math.random() * 2.8 : 1.3 + Math.random() * 2.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seedArr, 4));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uDensity: { value: initialTheme.snowDensity },
        uSpeed: { value: initialTheme.snowSpeed },
        uWind: { value: initialTheme.snowWind },
        uSparkle: { value: initialTheme.snowSparkle },
        uColor: { value: initialTheme.snowColor.clone() },
        uDayMix: { value: initialTheme.dayMix }
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        attribute float aSize;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uDensity;
        uniform float uSpeed;
        uniform float uWind;
        uniform float uSparkle;
        uniform float uDayMix;

        varying float vAlpha;
        varying float vSparkle;
        varying float vRot;
        varying float vIsBokeh;

        void main() {
          float thresh = aSeed.w;
          float vis = smoothstep(thresh - 0.08, thresh + 0.08, uDensity);

          float fallSpeed = aSeed.x * (0.9 + uSpeed * 1.45);
          float swayAmp = aSeed.y;
          float phase = aSeed.z;

          float boxH = 28.0;
          float boxW = 52.0;

          float y = mod(position.y - uTime * fallSpeed, boxH);
          float driftX = uTime * (0.45 + uWind * 1.35) + sin(uTime * 0.7 + phase + y * 0.25) * swayAmp;
          float driftZ = uTime * (0.20 + uWind * 0.55) + cos(uTime * 0.62 + phase * 1.3 + y * 0.22) * swayAmp;

          float x = mod(position.x + driftX + boxW * 0.5, boxW) - boxW * 0.5;
          float z = mod(position.z + driftZ + boxW * 0.5, boxW) - boxW * 0.5;

          vec3 pos = vec3(x, y - 0.5, z);
          float edgeFade = smoothstep(0.0, 1.8, y) * smoothstep(boxH, boxH - 2.6, y);

          float glint = pow(max(0.0, 0.5 + 0.5 * sin(uTime * (4.2 + aSeed.x * 3.0) + phase * 11.0)), 4.0);
          vSparkle = mix(0.22, 1.0, glint * uSparkle);
          vRot = uTime * (0.6 + aSeed.x * 0.8) + phase;
          vIsBokeh = step(3.4, aSize);
          vAlpha = vis * edgeFade * mix(0.48, 0.70, glint * uDayMix);

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          float modeScale = mix(1.0, 0.72, uDayMix);
          gl_PointSize = aSize * modeScale * uPixelRatio * (34.0 / max(-mvPos.z, 1.0));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uDayMix;

        varying float vAlpha;
        varying float vSparkle;
        varying float vRot;
        varying float vIsBokeh;

        void main() {
          if (vAlpha < 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float edge = smoothstep(0.5, 0.34, d);

          if (vIsBokeh > 0.5) {
            float bokeh = smoothstep(0.48, 0.14, d);
            float dr = d - 0.34;
            float rim = exp(-(dr * dr) * 60.0) * 0.20;
            gl_FragColor = vec4(uColor * (0.75 + vSparkle * 0.28), (bokeh * 0.26 + rim) * edge * vAlpha);
          } else {
            float c = cos(vRot);
            float s = sin(vRot);
            vec2 ruv = mat2(c, -s, s, c) * uv;

            float core = exp(-d * d * 26.0);
            float ang = atan(ruv.y, ruv.x);
            float hexArms = pow(abs(cos(ang * 3.0)), 6.0) * exp(-d * 6.5);
            float shape = (core + hexArms * 0.70) * edge;

            vec3 col = mix(uColor, vec3(1.0, 0.99, 0.92), vSparkle * 0.42);
            float intensity = mix(0.80, 1.08, vSparkle);
            gl_FragColor = vec4(col * intensity, clamp(shape, 0.0, 1.0) * vAlpha);
          }
        }
      `
    });

    const points = new THREE.Points(geo, this.material);
    points.frustumCulled = false;
    this.group.add(points);
  }

  public update(elapsed: number, theme: SceneTheme): void {
    this.material.uniforms.uTime.value = elapsed;
    this.material.uniforms.uDensity.value = theme.snowDensity;
    this.material.uniforms.uSpeed.value = theme.snowSpeed;
    this.material.uniforms.uWind.value = theme.snowWind;
    this.material.uniforms.uSparkle.value = theme.snowSparkle;
    this.material.uniforms.uColor.value.copy(theme.snowColor);
    this.material.uniforms.uDayMix.value = theme.dayMix;
  }

  public setPixelRatio(dpr: number): void {
    this.material.uniforms.uPixelRatio.value = dpr;
  }
}
