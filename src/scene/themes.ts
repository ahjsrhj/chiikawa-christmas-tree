import * as THREE from 'three';
import { SceneMode } from '../types';

export interface SceneTheme {
  id: SceneMode;
  label: string;
  sublabel: string;
  isLightUi: boolean;
  // Sky gradient
  skyTop: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  skyGround: THREE.Color;
  // Fog
  fogColor: THREE.Color;
  fogDensity: number;
  // Celestial
  auroraStrength: number;
  starsStrength: number;
  sunStrength: number;
  sunDirection: THREE.Vector3;
  sunColor: THREE.Color;
  // Weather particles
  snowDensity: number; // 0..1 (visible fraction)
  snowSpeed: number;
  snowWind: number;
  snowSparkle: number; // diamond dust shimmer in sunny mode
  snowColor: THREE.Color;
  // Tree palette
  foliageInner: THREE.Color;
  foliageOuter: THREE.Color;
  foliageTip: THREE.Color;
  ribbonPrimary: THREE.Color;
  ribbonSecondary: THREE.Color;
  starColor: THREE.Color;
  groundInner: THREE.Color;
  groundOuter: THREE.Color;
  floorGlowColor: THREE.Color;
  // Postprocessing
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  exposure: number;
  dayMix: number; // 0 = night, 0.35 = snowy twilight, 1 = sunny day
}

export const SCENE_THEMES: Record<SceneMode, SceneTheme> = {
  night: {
    id: 'night',
    label: '极光星夜',
    sublabel: '黑夜',
    isLightUi: false,
    skyTop: new THREE.Color('#020512'),
    skyMid: new THREE.Color('#07122b'),
    skyHorizon: new THREE.Color('#13244a'),
    skyGround: new THREE.Color('#040814'),
    fogColor: new THREE.Color('#060d20'),
    fogDensity: 0.015,
    auroraStrength: 1.0,
    starsStrength: 1.0,
    sunStrength: 0.0,
    sunDirection: new THREE.Vector3(0.45, 0.38, -0.8).normalize(),
    sunColor: new THREE.Color('#ffdca8'),
    snowDensity: 0.22,
    snowSpeed: 0.55,
    snowWind: 0.35,
    snowSparkle: 0.45,
    snowColor: new THREE.Color('#d8eeff'),
    foliageInner: new THREE.Color('#084b36'),
    foliageOuter: new THREE.Color('#159c6b'),
    foliageTip: new THREE.Color('#ffd98a'),
    ribbonPrimary: new THREE.Color('#ffcf66'),
    ribbonSecondary: new THREE.Color('#ff7eb6'),
    starColor: new THREE.Color('#fff2b2'),
    groundInner: new THREE.Color('#47c8ff'),
    groundOuter: new THREE.Color('#ffd27d'),
    floorGlowColor: new THREE.Color('#1d4b7a'),
    bloomStrength: 0.98,
    bloomRadius: 0.72,
    bloomThreshold: 0.22,
    exposure: 1.18,
    dayMix: 0.0
  },
  snow: {
    id: 'snow',
    label: '瑞雪纷飞',
    sublabel: '下雪',
    isLightUi: false,
    skyTop: new THREE.Color('#0d1e38'),
    skyMid: new THREE.Color('#1d3b62'),
    skyHorizon: new THREE.Color('#5a7ea3'),
    skyGround: new THREE.Color('#1a2d45'),
    fogColor: new THREE.Color('#274363'),
    fogDensity: 0.022,
    auroraStrength: 0.25,
    starsStrength: 0.22,
    sunStrength: 0.08,
    sunDirection: new THREE.Vector3(-0.35, 0.45, -0.82).normalize(),
    sunColor: new THREE.Color('#d9ecff'),
    snowDensity: 1.0,
    snowSpeed: 1.55,
    snowWind: 1.45,
    snowSparkle: 0.75,
    snowColor: new THREE.Color('#f4fbff'),
    foliageInner: new THREE.Color('#0e584d'),
    foliageOuter: new THREE.Color('#2da896'),
    foliageTip: new THREE.Color('#dff7ff'),
    ribbonPrimary: new THREE.Color('#9beeff'),
    ribbonSecondary: new THREE.Color('#ffe08c'),
    starColor: new THREE.Color('#e8fbff'),
    groundInner: new THREE.Color('#b8eeff'),
    groundOuter: new THREE.Color('#7cb8ff'),
    floorGlowColor: new THREE.Color('#5b94c7'),
    bloomStrength: 0.76,
    bloomRadius: 0.65,
    bloomThreshold: 0.30,
    exposure: 1.12,
    dayMix: 0.35
  },
  sunny: {
    id: 'sunny',
    label: '金辉晴冬',
    sublabel: '晴天',
    isLightUi: true,
    skyTop: new THREE.Color('#1a5ea8'),
    skyMid: new THREE.Color('#4c93d1'),
    skyHorizon: new THREE.Color('#f7d5a8'),
    skyGround: new THREE.Color('#8cb5d8'),
    fogColor: new THREE.Color('#9fc4df'),
    fogDensity: 0.011,
    auroraStrength: 0.0,
    starsStrength: 0.0,
    sunStrength: 1.0,
    sunDirection: new THREE.Vector3(0.58, 0.32, -0.75).normalize(),
    sunColor: new THREE.Color('#fff1cc'),
    snowDensity: 0.35,
    snowSpeed: 0.35,
    snowWind: 0.42,
    snowSparkle: 1.0,
    snowColor: new THREE.Color('#fff8dd'),
    foliageInner: new THREE.Color('#094a29'),
    foliageOuter: new THREE.Color('#198249'),
    foliageTip: new THREE.Color('#ffe394'),
    ribbonPrimary: new THREE.Color('#ffba3b'),
    ribbonSecondary: new THREE.Color('#ff5c77'),
    starColor: new THREE.Color('#fff5c0'),
    groundInner: new THREE.Color('#ffe49e'),
    groundOuter: new THREE.Color('#9ee2ff'),
    floorGlowColor: new THREE.Color('#c8dff2'),
    bloomStrength: 0.44,
    bloomRadius: 0.48,
    bloomThreshold: 0.56,
    exposure: 1.05,
    dayMix: 1.0
  }
};

export function cloneTheme(src: SceneTheme): SceneTheme {
  return {
    ...src,
    skyTop: src.skyTop.clone(),
    skyMid: src.skyMid.clone(),
    skyHorizon: src.skyHorizon.clone(),
    skyGround: src.skyGround.clone(),
    fogColor: src.fogColor.clone(),
    sunDirection: src.sunDirection.clone(),
    sunColor: src.sunColor.clone(),
    snowColor: src.snowColor.clone(),
    foliageInner: src.foliageInner.clone(),
    foliageOuter: src.foliageOuter.clone(),
    foliageTip: src.foliageTip.clone(),
    ribbonPrimary: src.ribbonPrimary.clone(),
    ribbonSecondary: src.ribbonSecondary.clone(),
    starColor: src.starColor.clone(),
    groundInner: src.groundInner.clone(),
    groundOuter: src.groundOuter.clone(),
    floorGlowColor: src.floorGlowColor.clone()
  };
}

export function lerpTheme(current: SceneTheme, target: SceneTheme, alpha: number): void {
  current.skyTop.lerp(target.skyTop, alpha);
  current.skyMid.lerp(target.skyMid, alpha);
  current.skyHorizon.lerp(target.skyHorizon, alpha);
  current.skyGround.lerp(target.skyGround, alpha);
  current.fogColor.lerp(target.fogColor, alpha);
  current.fogDensity += (target.fogDensity - current.fogDensity) * alpha;
  current.auroraStrength += (target.auroraStrength - current.auroraStrength) * alpha;
  current.starsStrength += (target.starsStrength - current.starsStrength) * alpha;
  current.sunStrength += (target.sunStrength - current.sunStrength) * alpha;
  current.sunDirection.lerp(target.sunDirection, alpha).normalize();
  current.sunColor.lerp(target.sunColor, alpha);
  current.snowDensity += (target.snowDensity - current.snowDensity) * alpha;
  current.snowSpeed += (target.snowSpeed - current.snowSpeed) * alpha;
  current.snowWind += (target.snowWind - current.snowWind) * alpha;
  current.snowSparkle += (target.snowSparkle - current.snowSparkle) * alpha;
  current.snowColor.lerp(target.snowColor, alpha);
  current.foliageInner.lerp(target.foliageInner, alpha);
  current.foliageOuter.lerp(target.foliageOuter, alpha);
  current.foliageTip.lerp(target.foliageTip, alpha);
  current.ribbonPrimary.lerp(target.ribbonPrimary, alpha);
  current.ribbonSecondary.lerp(target.ribbonSecondary, alpha);
  current.starColor.lerp(target.starColor, alpha);
  current.groundInner.lerp(target.groundInner, alpha);
  current.groundOuter.lerp(target.groundOuter, alpha);
  current.floorGlowColor.lerp(target.floorGlowColor, alpha);
  current.bloomStrength += (target.bloomStrength - current.bloomStrength) * alpha;
  current.bloomRadius += (target.bloomRadius - current.bloomRadius) * alpha;
  current.bloomThreshold += (target.bloomThreshold - current.bloomThreshold) * alpha;
  current.exposure += (target.exposure - current.exposure) * alpha;
  current.dayMix += (target.dayMix - current.dayMix) * alpha;
}
