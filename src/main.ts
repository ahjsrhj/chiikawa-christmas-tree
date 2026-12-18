import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import './style.css';
import { RippleEvent, SceneMode } from './types';
import { cloneTheme, lerpTheme, SCENE_THEMES } from './scene/themes';
import { SkySystem } from './scene/skySystem';
import { ChristmasTree } from './scene/christmasTree';
import { GroundSystem } from './scene/groundSystem';
import { WeatherSystem } from './scene/weatherSystem';
import { InteractionSystem } from './scene/interactionSystem';
import { FestiveMusicEngine } from './audio/musicEngine';

const MODE_ORDER: SceneMode[] = ['sunny', 'snow', 'night'];

class ChristmasApp {
  private container: HTMLElement;
  private appRoot: HTMLElement;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;

  private skySystem: SkySystem;
  private tree: ChristmasTree;
  private groundSystem: GroundSystem;
  private weatherSystem: WeatherSystem;
  private interactionSystem: InteractionSystem;
  private music: FestiveMusicEngine;

  private currentMode: SceneMode = 'night';
  private liveTheme = cloneTheme(SCENE_THEMES.night);
  private targetTheme = SCENE_THEMES.night;

  private ripples: RippleEvent[] = [];
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private clock = new THREE.Clock();
  private elapsed = 0;

  // Tap vs Drag disambiguation
  private pointerDownPos = { x: 0, y: 0, time: 0 };
  private isPointerDown = false;
  private hasInteracted = false;
  private userManuallyPaused = false;
  private autoRotateResumeTimer: number | null = null;

  // DOM references
  private sceneSlider!: HTMLElement;
  private sceneButtons!: NodeListOf<HTMLButtonElement>;
  private sceneBadgeLabel!: HTMLElement;
  private gestureHint!: HTMLElement;
  private musicDisc!: HTMLElement;
  private musicTitle!: HTMLElement;
  private musicSubtitle!: HTMLElement;
  private vizBars!: NodeListOf<HTMLElement>;
  private btnPlay!: HTMLButtonElement;
  private iconPlay!: HTMLElement;
  private iconPause!: HTMLElement;
  private iconVolOn!: HTMLElement;
  private iconVolOff!: HTMLElement;

  constructor() {
    this.appRoot = document.getElementById('app')!;
    this.container = document.getElementById('canvas-container')!;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // 1. WebGL Renderer (high performance + smooth tone mapping for HDR bloom)
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.liveTheme.exposure;
    this.container.appendChild(this.renderer.domElement);

    // 2. Scene & Atmospheric Fog
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.liveTheme.fogColor.getHex(), this.liveTheme.fogDensity);

    // 3. Camera framed for both Landscape & Portrait tablets
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 220);
    this.applyResponsiveCamera(width, height, true);

    // 4. Touch-optimized smooth inertia OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 5.1, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.enableZoom = true;
    this.controls.rotateSpeed = 0.72;
    this.controls.minDistance = 9.5;
    this.controls.maxDistance = 26.5;
    this.controls.minPolarAngle = Math.PI * 0.20;
    this.controls.maxPolarAngle = Math.PI * 0.54;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.68;

    this.controls.addEventListener('start', () => {
      this.markInteracted();
      this.controls.autoRotate = false;
      if (this.autoRotateResumeTimer !== null) {
        window.clearTimeout(this.autoRotateResumeTimer);
        this.autoRotateResumeTimer = null;
      }
    });

    this.controls.addEventListener('end', () => {
      if (this.autoRotateResumeTimer !== null) {
        window.clearTimeout(this.autoRotateResumeTimer);
      }
      // Gently resume majestic slow rotation after 3.2s of stillness
      this.autoRotateResumeTimer = window.setTimeout(() => {
        this.controls.autoRotate = true;
      }, 3200);
    });

    // 5. Post-Processing Pipeline (UnrealBloomPass for dazzling luminous particles!)
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      this.liveTheme.bloomStrength,
      this.liveTheme.bloomRadius,
      this.liveTheme.bloomThreshold
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // 6. Build All Particle & Atmosphere Systems
    this.skySystem = new SkySystem(this.liveTheme);
    this.tree = new ChristmasTree(this.liveTheme);
    this.groundSystem = new GroundSystem(this.liveTheme);
    this.weatherSystem = new WeatherSystem(this.liveTheme);
    this.interactionSystem = new InteractionSystem();
    this.music = new FestiveMusicEngine();

    this.scene.add(this.skySystem.group);
    this.scene.add(this.groundSystem.group);
    this.scene.add(this.tree.group);
    this.scene.add(this.weatherSystem.group);
    this.scene.add(this.interactionSystem.group);

    // 7. Wire up UI & Canvas Interactions
    this.initUI();
    this.initPointerEvents();
    window.addEventListener('resize', this.onResize);

    // Subtle celebratory welcome starburst right at the crown after 0.6s
    window.setTimeout(() => {
      this.triggerEffectAt(new THREE.Vector3(0, 8.8, 1.2), false);
    }, 650);

    this.animate();
  }

  private applyResponsiveCamera(width: number, height: number, initial: boolean): void {
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    if (initial) {
      // Portrait tablets need slightly more distance so the wide lower boughs & gifts breathe comfortably
      const dist = aspect < 0.85 ? 20.5 : aspect < 1.15 ? 17.6 : 15.8;
      this.camera.position.set(0, 6.2, dist);
    }
  }

  private initUI(): void {
    this.sceneSlider = document.getElementById('scene-slider')!;
    this.sceneButtons = document.querySelectorAll<HTMLButtonElement>('.scene-btn');
    this.sceneBadgeLabel = document.getElementById('scene-badge-label')!;
    this.gestureHint = document.getElementById('gesture-hint')!;

    this.musicDisc = document.getElementById('music-disc')!;
    this.musicTitle = document.getElementById('music-title')!;
    this.musicSubtitle = document.getElementById('music-subtitle')!;
    this.vizBars = document.querySelectorAll<HTMLElement>('#music-visualizer span');
    this.btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
    this.iconPlay = document.getElementById('icon-play')!;
    this.iconPause = document.getElementById('icon-pause')!;
    this.iconVolOn = document.getElementById('icon-vol-on')!;
    this.iconVolOff = document.getElementById('icon-vol-off')!;

    // Scene switcher clicks
    this.sceneButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode as SceneMode;
        if (mode) this.setSceneMode(mode);
      });
    });

    // Music player controls
    this.btnPlay.addEventListener('click', () => {
      if (this.music.getIsPlaying()) {
        this.userManuallyPaused = true;
        this.music.pause();
      } else {
        this.userManuallyPaused = false;
        this.music.start();
      }
    });

    document.getElementById('btn-prev')!.addEventListener('click', () => {
      this.music.prevTrack();
      if (!this.music.getIsPlaying()) {
        this.userManuallyPaused = false;
        this.music.start();
      }
    });

    document.getElementById('btn-next')!.addEventListener('click', () => {
      this.music.nextTrack();
      if (!this.music.getIsPlaying()) {
        this.userManuallyPaused = false;
        this.music.start();
      }
    });

    document.getElementById('btn-mute')!.addEventListener('click', () => {
      this.music.toggleMute();
    });

    // Zen / pure art-frame mode toggle
    const btnZen = document.getElementById('btn-zen')!;
    const eyeOpen = document.getElementById('icon-eye-open')!;
    const eyeClosed = document.getElementById('icon-eye-closed')!;
    btnZen.addEventListener('click', () => {
      const isZen = this.appRoot.classList.toggle('zen-mode');
      eyeOpen.classList.toggle('hidden', isZen);
      eyeClosed.classList.toggle('hidden', !isZen);
    });

    this.music.onStateChange(() => this.syncMusicUI());
    this.syncMusicUI();
    this.setSceneMode(this.currentMode, true);
  }

  private setSceneMode(mode: SceneMode, immediate = false): void {
    this.currentMode = mode;
    this.targetTheme = SCENE_THEMES[mode];
    if (immediate) {
      this.liveTheme = cloneTheme(this.targetTheme);
    }

    this.appRoot.setAttribute('data-theme', mode);
    this.sceneBadgeLabel.textContent = this.targetTheme.label;

    const idx = MODE_ORDER.indexOf(mode);
    this.sceneSlider.style.transform = `translateX(${idx * 100}%)`;

    this.sceneButtons.forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    // Add a delicate atmospheric shimmer ripple from the star crown on mode switch
    if (!immediate) {
      this.ripples.unshift({
        origin: [0, 9.6, 0],
        startTime: this.elapsed,
        hueShift: mode === 'sunny' ? 0.12 : mode === 'snow' ? 0.55 : 0.78
      });
      if (this.ripples.length > 3) this.ripples.pop();
    }
  }

  private syncMusicUI(): void {
    const track = this.music.getCurrentTrack();
    const playing = this.music.getIsPlaying();
    const muted = this.music.getIsMuted();

    this.musicTitle.textContent = track.title;
    this.musicSubtitle.textContent = track.subtitle;
    this.musicDisc.classList.toggle('playing', playing && !muted);
    this.btnPlay.classList.toggle('pulse-hint', !playing);

    this.iconPlay.classList.toggle('hidden', playing);
    this.iconPause.classList.toggle('hidden', !playing);
    this.iconVolOn.classList.toggle('hidden', muted);
    this.iconVolOff.classList.toggle('hidden', !muted);
  }

  private initPointerEvents(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary) return;
      this.isPointerDown = true;
      this.pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
    });

    dom.addEventListener('pointerup', (e) => {
      if (!e.isPrimary || !this.isPointerDown) return;
      this.isPointerDown = false;

      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      const dist = Math.hypot(dx, dy);
      const dtMs = performance.now() - this.pointerDownPos.time;

      // Distinguish crisp tap/click from rotation drag
      if (dist < 14 && dtMs < 420) {
        this.markInteracted();
        this.handleCanvasTap(e.clientX, e.clientY);
      }
    });

    dom.addEventListener('pointercancel', () => {
      this.isPointerDown = false;
    });
  }

  private markInteracted(): void {
    if (!this.hasInteracted) {
      this.hasInteracted = true;
      this.gestureHint.classList.add('fade-out');
      // Gently start festive background music on first touch if not manually paused
      if (!this.music.getIsPlaying() && !this.userManuallyPaused) {
        this.music.start();
      }
    }
  }

  private handleCanvasTap(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    // 1. Check direct intersection with the Christmas Tree cone proxy
    const hits = this.raycaster.intersectObject(this.tree.hitMesh, false);
    let targetPoint: THREE.Vector3;

    if (hits.length > 0) {
      targetPoint = hits[0].point.clone();
    } else {
      // 2. Otherwise intersect a camera-facing plane through the tree center
      const camDir = new THREE.Vector3();
      this.camera.getWorldDirection(camDir);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        camDir.negate(),
        new THREE.Vector3(0, 5.2, 0)
      );
      targetPoint = new THREE.Vector3();
      const intersected = this.raycaster.ray.intersectPlane(plane, targetPoint);
      if (!intersected) {
        targetPoint.set(0, 5.5, 0);
      }
      // Keep firework nicely within scenic bounds
      targetPoint.y = THREE.MathUtils.clamp(targetPoint.y, 1.0, 12.2);
      const xzLen = Math.hypot(targetPoint.x, targetPoint.z);
      if (xzLen > 7.5) {
        targetPoint.x *= 7.5 / xzLen;
        targetPoint.z *= 7.5 / xzLen;
      }
    }

    this.triggerEffectAt(targetPoint, true);
  }

  private triggerEffectAt(point: THREE.Vector3, playSound: boolean): void {
    const hueShift = this.interactionSystem.spawnBurst(point, this.elapsed, this.camera.position);

    // Register 3D shockwave ripple across the particle Christmas tree
    this.ripples.unshift({
      origin: [point.x, point.y, point.z],
      startTime: this.elapsed,
      hueShift
    });
    if (this.ripples.length > 3) {
      this.ripples.pop();
    }

    if (playSound) {
      this.music.playTapChime();
    }
  }

  private updateVisualizer(bins: Uint8Array, playing: boolean, muted: boolean): void {
    const barCount = this.vizBars.length;
    for (let i = 0; i < barCount; i++) {
      let hPx: number;
      if (playing && !muted) {
        const binIdx = Math.min(bins.length - 1, 2 + i * 3);
        const norm = bins[binIdx] / 255;
        hPx = 3 + Math.round(norm * 12);
      } else {
        hPx = 3;
      }
      this.vizBars[i].style.height = `${hPx}px`;
    }
  }

  private onResize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.applyResponsiveCamera(width, height, false);

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);

    this.skySystem.setPixelRatio(dpr);
    this.tree.setPixelRatio(dpr);
    this.groundSystem.setPixelRatio(dpr);
    this.weatherSystem.setPixelRatio(dpr);
    this.interactionSystem.setPixelRatio(dpr);
  };

  private animate = (): void => {
    requestAnimationFrame(this.animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    // 1. Smoothly interpolate theme parameters for velvety 1.3s scene transitions
    const lerpAlpha = 1 - Math.exp(-dt * 2.6);
    lerpTheme(this.liveTheme, this.targetTheme, lerpAlpha);

    // Sync fog, exposure & bloom dynamically
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.liveTheme.fogColor);
      this.scene.fog.density = this.liveTheme.fogDensity;
    }
    this.renderer.toneMappingExposure = this.liveTheme.exposure;
    this.bloomPass.strength = this.liveTheme.bloomStrength;
    this.bloomPass.radius = this.liveTheme.bloomRadius;
    this.bloomPass.threshold = this.liveTheme.bloomThreshold;

    // 2. Sample audio metrics & update live HUD spectrum visualizer
    const audio = this.music.sampleMetrics(this.elapsed);
    this.updateVisualizer(audio.bins, this.music.getIsPlaying(), this.music.getIsMuted());

    // 3. Update OrbitControls & all GPU particle systems
    this.controls.update();
    this.skySystem.update(this.elapsed, dt, this.liveTheme, audio.energy);
    this.tree.update(this.elapsed, this.liveTheme, audio, this.ripples);
    this.groundSystem.update(this.elapsed, this.liveTheme, audio);
    this.weatherSystem.update(this.elapsed, this.liveTheme);
    this.interactionSystem.update(this.elapsed, this.camera.position);

    // 4. Render with HDR Bloom
    this.composer.render();
  };
}

// Boot once DOM is ready
new ChristmasApp();
