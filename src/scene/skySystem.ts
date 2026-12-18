import * as THREE from 'three';
import { SceneTheme } from './themes';

interface ShootingStar {
  line: THREE.Line;
  material: THREE.ShaderMaterial;
  startPos: THREE.Vector3;
  velocity: THREE.Vector3;
  age: number;
  lifetime: number;
  cooldown: number;
  active: boolean;
}

export class SkySystem {
  public readonly group = new THREE.Group();
  private skyMat: THREE.ShaderMaterial;
  private starMat: THREE.ShaderMaterial;
  private shootingStars: ShootingStar[] = [];

  constructor(initialTheme: SceneTheme) {
    // 1. Custom Sky Dome (Atmosphere + Aurora Borealis + Winter Sun + Moon)
    const skyGeo = new THREE.SphereGeometry(95, 48, 32);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uTop: { value: initialTheme.skyTop.clone() },
        uMid: { value: initialTheme.skyMid.clone() },
        uHorizon: { value: initialTheme.skyHorizon.clone() },
        uGround: { value: initialTheme.skyGround.clone() },
        uAuroraStrength: { value: initialTheme.auroraStrength },
        uSunStrength: { value: initialTheme.sunStrength },
        uSunDir: { value: initialTheme.sunDirection.clone() },
        uSunColor: { value: initialTheme.sunColor.clone() },
        uAudioEnergy: { value: 0 }
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        uniform float uAuroraStrength;
        uniform float uSunStrength;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uAudioEnergy;

        varying vec3 vWorldDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = rot * p * 2.02;
            a *= 0.5;
          }
          return v;
        }

        vec3 computeAurora(vec3 dir, float time) {
          if (dir.y < 0.02) return vec3(0.0);
          // Project onto upper sky dome plane
          vec2 uv = dir.xz / (dir.y + 0.32);

          // Flowing ribbon waves
          float wave1 = sin(uv.x * 1.35 + time * 0.22 + fbm(uv * 0.8 + time * 0.08) * 3.2);
          float dy1 = uv.y * 0.85 + 0.65 - wave1 * 0.52;
          float band1 = exp(-(dy1 * dy1) * 4.5);

          float wave2 = cos(uv.x * 1.85 - time * 0.17 + fbm(uv * 1.1 - time * 0.06) * 2.6);
          float dy2 = uv.y * 0.72 - 0.15 - wave2 * 0.45;
          float band2 = exp(-(dy2 * dy2) * 5.2);

          // Vertical curtain striations
          float rays1 = fbm(vec2(uv.x * 5.5 + time * 0.16, uv.y * 1.2 - time * 0.05));
          float rays2 = fbm(vec2(uv.x * 7.2 - time * 0.12, uv.y * 1.5 + time * 0.04));

          float curtain1 = band1 * smoothstep(0.28, 0.88, rays1);
          float curtain2 = band2 * smoothstep(0.32, 0.85, rays2);

          // Height fade (strongest between y = 0.14 and 0.65)
          float elevMask = smoothstep(0.04, 0.22, dir.y) * smoothstep(0.92, 0.35, dir.y);

          vec3 colEmerald = vec3(0.10, 0.95, 0.68);
          vec3 colCyan    = vec3(0.18, 0.78, 1.00);
          vec3 colViolet  = vec3(0.62, 0.24, 0.96);

          vec3 c1 = mix(colEmerald, colCyan, smoothstep(0.15, 0.55, dir.y));
          vec3 c2 = mix(colCyan, colViolet, smoothstep(0.18, 0.60, dir.y));

          float pulse = 1.0 + uAudioEnergy * 0.28;
          return (c1 * curtain1 * 0.65 + c2 * curtain2 * 0.55) * elevMask * pulse;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float y = dir.y;

          // Rich vertical sky gradient
          vec3 col;
          if (y < 0.0) {
            col = mix(uHorizon, uGround, smoothstep(0.0, -0.35, y));
          } else {
            vec3 lower = mix(uHorizon, uMid, smoothstep(0.0, 0.26, y));
            col = mix(lower, uTop, smoothstep(0.20, 0.78, y));
          }

          // Subtle milky way / snowy horizon mist band
          float horizonBand = exp(-abs(y - 0.02) * 11.0);
          col += uHorizon * horizonBand * 0.12;

          // Aurora Borealis
          if (uAuroraStrength > 0.005) {
            col += computeAurora(dir, uTime) * uAuroraStrength * 0.82;
          }

          // Winter Sun + Warm Crepuscular Glow (Sunny mode)
          if (uSunStrength > 0.005) {
            vec3 sunDir = normalize(uSunDir);
            float cosTheta = max(dot(dir, sunDir), 0.0);

            // Wide warm atmospheric scattering around sun
            float mie = pow(cosTheta, 5.0) * 0.42 + pow(cosTheta, 28.0) * 0.65;
            // Crisp glowing solar disc
            float disc = smoothstep(0.9965, 0.9992, cosTheta) * 2.2;

            // Animated subtle sunbeams radiating from sun
            vec3 upRef = vec3(0.0, 1.0, 0.0);
            vec3 sunRight = normalize(cross(upRef, sunDir));
            vec3 sunUp = cross(sunDir, sunRight);
            float ang = atan(dot(dir, sunUp), dot(dir, sunRight));
            float rays = 0.5 + 0.5 * sin(ang * 10.0 + uTime * 0.25) * cos(ang * 6.0 - uTime * 0.18);
            float rayHalo = pow(cosTheta, 10.0) * rays * 0.28;

            // Soft sunlit winter cirrus clouds
            if (y > 0.04) {
              vec2 cloudUv = dir.xz / (y + 0.25) * 0.45 + vec2(uTime * 0.008, -uTime * 0.004);
              float cloud = smoothstep(0.52, 0.85, fbm(cloudUv * 2.2)) * smoothstep(0.04, 0.22, y) * smoothstep(0.85, 0.25, y);
              col = mix(col, mix(vec3(1.0, 0.97, 0.92), uSunColor, 0.35), cloud * 0.32 * uSunStrength);
            }

            col += uSunColor * (mie + disc + rayHalo) * uSunStrength;
          }

          // Subtle soft moon glow in Night mode
          if (uAuroraStrength > 0.2) {
            vec3 moonDir = normalize(vec3(-0.55, 0.46, -0.70));
            float mDot = max(dot(dir, moonDir), 0.0);
            float moonHalo = pow(mDot, 22.0) * 0.22 + smoothstep(0.9985, 0.9996, mDot) * 1.1;
            col += vec3(0.84, 0.92, 1.0) * moonHalo * uAuroraStrength;
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.group.add(skyMesh);

    // 2. Deep-Space Twinkling Starfield (~3,200 stars)
    const starCount = 3200;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);

    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#cce4ff'),
      new THREE.Color('#ffe8c4'),
      new THREE.Color('#a6d8ff'),
      new THREE.Color('#ffd9f0')
    ];

    for (let i = 0; i < starCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      // Bias slightly upward so stars fill the sky dome nicely above horizon
      const phi = Math.acos(0.02 + v * 0.98);
      const r = 72 + Math.random() * 14;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) - 2.0;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = palette[Math.floor(Math.random() * palette.length)];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;

      const bright = Math.random() > 0.92;
      sizes[i] = bright ? 2.6 + Math.random() * 2.8 : 0.8 + Math.random() * 1.6;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.starMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uStrength: { value: initialTheme.starsStrength },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;

        uniform float uTime;
        uniform float uStrength;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float twinkle = 0.55 + 0.45 * sin(uTime * (1.8 + fract(aPhase) * 2.5) + aPhase * 6.28);
          vColor = aColor;
          vAlpha = twinkle * uStrength;
          gl_PointSize = aSize * uPixelRatio * (90.0 / max(-mvPos.z, 1.0)) * (0.75 + 0.35 * twinkle);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          if (vAlpha < 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          // Crisp star core + subtle 4-point cross sparkle
          float core = exp(-d * d * 26.0);
          float crossRay = exp(-abs(uv.x) * 24.0) * exp(-abs(uv.y) * 5.0)
                         + exp(-abs(uv.y) * 24.0) * exp(-abs(uv.x) * 5.0);
          float glow = core + crossRay * 0.32;
          gl_FragColor = vec4(vColor * (1.1 + core * 0.6), glow * vAlpha);
        }
      `
    });

    const stars = new THREE.Points(starGeo, this.starMat);
    this.group.add(stars);

    // 3. Shooting Stars Pool (3 periodic meteors in Night sky)
    for (let i = 0; i < 3; i++) {
      this.shootingStars.push(this.createShootingStar(2.5 + i * 3.8));
    }
  }

  private createShootingStar(initialCooldown: number): ShootingStar {
    const segments = 24;
    const positions = new Float32Array(segments * 3);
    const progress = new Float32Array(segments);
    for (let i = 0; i < segments; i++) {
      progress[i] = i / (segments - 1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uOpacity: { value: 0 },
        uColorHead: { value: new THREE.Color('#fff9de') },
        uColorTail: { value: new THREE.Color('#5ce1ff') }
      },
      vertexShader: /* glsl */ `
        attribute float aProgress;
        varying float vProgress;
        void main() {
          vProgress = aProgress;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform vec3 uColorHead;
        uniform vec3 uColorTail;
        varying float vProgress;
        void main() {
          float fade = pow(max(0.0, 1.0 - vProgress), 2.2);
          vec3 col = mix(uColorHead, uColorTail, vProgress);
          gl_FragColor = vec4(col * 1.7, fade * uOpacity);
        }
      `
    });

    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    this.group.add(line);

    return {
      line,
      material: mat,
      startPos: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      age: 0,
      lifetime: 1.1,
      cooldown: initialCooldown,
      active: false
    };
  }

  private spawnShootingStar(s: ShootingStar): void {
    const angle = Math.random() * Math.PI * 2;
    const radius = 58 + Math.random() * 14;
    const height = 26 + Math.random() * 24;
    s.startPos.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);

    // Tangential downward streak across the sky
    const tangent = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
    if (Math.random() > 0.5) tangent.negate();
    s.velocity
      .copy(tangent)
      .multiplyScalar(28 + Math.random() * 18)
      .add(new THREE.Vector3(0, -(11 + Math.random() * 9), 0));

    s.age = 0;
    s.lifetime = 0.85 + Math.random() * 0.55;
    s.active = true;
  }

  public update(elapsed: number, dt: number, theme: SceneTheme, audioEnergy: number): void {
    this.skyMat.uniforms.uTime.value = elapsed;
    this.skyMat.uniforms.uTop.value.copy(theme.skyTop);
    this.skyMat.uniforms.uMid.value.copy(theme.skyMid);
    this.skyMat.uniforms.uHorizon.value.copy(theme.skyHorizon);
    this.skyMat.uniforms.uGround.value.copy(theme.skyGround);
    this.skyMat.uniforms.uAuroraStrength.value = theme.auroraStrength;
    this.skyMat.uniforms.uSunStrength.value = theme.sunStrength;
    this.skyMat.uniforms.uSunDir.value.copy(theme.sunDirection);
    this.skyMat.uniforms.uSunColor.value.copy(theme.sunColor);
    this.skyMat.uniforms.uAudioEnergy.value = audioEnergy;

    this.starMat.uniforms.uTime.value = elapsed;
    this.starMat.uniforms.uStrength.value = theme.starsStrength;

    // Update shooting stars
    const allowMeteors = theme.starsStrength > 0.35;
    for (const s of this.shootingStars) {
      if (!s.active) {
        s.material.uniforms.uOpacity.value = 0;
        if (allowMeteors) {
          s.cooldown -= dt;
          if (s.cooldown <= 0) {
            this.spawnShootingStar(s);
          }
        }
        continue;
      }

      s.age += dt;
      if (s.age >= s.lifetime) {
        s.active = false;
        s.cooldown = 3.5 + Math.random() * 5.5;
        s.material.uniforms.uOpacity.value = 0;
        continue;
      }

      const t = s.age / s.lifetime;
      const env = Math.sin(t * Math.PI);
      s.material.uniforms.uOpacity.value = env * theme.starsStrength * 0.95;

      const posAttr = s.line.geometry.getAttribute('position') as THREE.BufferAttribute;
      const count = posAttr.count;
      const headX = s.startPos.x + s.velocity.x * s.age;
      const headY = s.startPos.y + s.velocity.y * s.age;
      const headZ = s.startPos.z + s.velocity.z * s.age;
      const tailDuration = 0.24;

      for (let i = 0; i < count; i++) {
        const frac = i / (count - 1);
        const back = frac * tailDuration;
        posAttr.setXYZ(
          i,
          headX - s.velocity.x * back,
          headY - s.velocity.y * back,
          headZ - s.velocity.z * back
        );
      }
      posAttr.needsUpdate = true;
    }
  }

  public setPixelRatio(dpr: number): void {
    this.starMat.uniforms.uPixelRatio.value = dpr;
  }
}
