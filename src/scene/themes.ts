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
  snowDensity: number;
  snowSpeed: number;
  snowWind: number;
  snowSparkle: number;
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
  // Postprocessing (calibrated for crisp selective HDR bloom, zero whiteout)
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  exposure: number;
  dayMix: number;
}

export const SCENE_THEMES: Record<SceneMode, SceneTheme> = {
  night: {
    id: 'night',
    label: '极光星夜',
    sublabel: '黑夜',
    isLightUi: false,
    skyTop: new THREE.Color('#020512'),
    skyMid: new THREE.Color('#061129'),
    skyHorizon: new THREE.Color('#102042'),
    skyGround: new THREE.Color('#030712'),
    fogColor: new THREE.Color('#060c1f'),
    fogDensity: 0.011,
    auroraStrength: 1.0,
    starsStrength: 1.0,
    sunStrength: 0.0,
    sunDirection: new THREE.Vector3(0.45, 0.38, -0.8).normalize(),
    sunColor: new THREE.Color('#ffdca8'),
    snowDensity: 0.22,
    snowSpeed: 0.55,
    snowWind: 0.35,
    snowSparkle: 0.45,
    snowColor: new THREE.Color('#d2ebff'),
    foliageInner: new THREE.Color('#032b1c'),
    foliageOuter: new THREE.Color('#0e6b47'),
    foliageTip: new THREE.Color('#f7c663'),
    ribbonPrimary: new THREE.Color('#ffb838'),
    ribbonSecondary: new THREE.Color('#ff5e99'),
    starColor: new THREE.Color('#ffe68c'),
    groundInner: new THREE.Color('#38b6ff'),
    groundOuter: new THREE.Color('#ffca6b'),
    floorGlowColor: new THREE.Color('#112f52'),
    bloomStrength: 0.52,
    bloomRadius: 0.52,
    bloomThreshold: 0.66,
    exposure: 1.02,
    dayMix: 0.0
  },
  snow: {
    id: 'snow',
    label: '瑞雪纷飞',
    sublabel: '下雪',
    isLightUi: false,
    skyTop: new THREE.Color('#0b1b33'),
    skyMid: new THREE.Color('#193459'),
    skyHorizon: new THREE.Color('#4d7094'),
    skyGround: new THREE.Color('#16273d'),
    fogColor: new THREE.Color('#223b59'),
    fogDensity: 0.016,
    auroraStrength: 0.22,
    starsStrength: 0.22,
    sunStrength: 0.06,
    sunDirection: new THREE.Vector3(-0.35, 0.45, -0.82).normalize(),
    sunColor: new THREE.Color('#d9ecff'),
    snowDensity: 1.0,
    snowSpeed: 1.45,
    snowWind: 1.35,
    snowSparkle: 0.72,
    snowColor: new THREE.Color('#eef9ff'),
    foliageInner: new THREE.Color('#063630'),
    foliageOuter: new THREE.Color('#1a7d70'),
    foliageTip: new THREE.Color('#b8ebff'),
    ribbonPrimary: new THREE.Color('#6ee0ff'),
    ribbonSecondary: new THREE.Color('#ffd066'),
    starColor: new THREE.Color('#d9f6ff'),
    groundInner: new THREE.Color('#8cdfff'),
    groundOuter: new THREE.Color('#5a9be6'),
    floorGlowColor: new THREE.Color('#325b85'),
    bloomStrength: 0.36,
    bloomRadius: 0.44,
    bloomThreshold: 0.75,
    exposure: 0.96,
    dayMix: 0.35
  },
  sunny: {
    id: 'sunny',
    label: '金辉晴冬',
    sublabel: '晴天',
    isLightUi: true,
    skyTop: new THREE.Color('#19589e'),
    skyMid: new THREE.Color('#4789c7'),
    skyHorizon: new THREE.Color('#ebc698'),
    skyGround: new THREE.Color('#80a8cc'),
    fogColor: new THREE.Color('#92b8d6'),
    fogDensity: 0.008,
    auroraStrength: 0.0,
    starsStrength: 0.0,
    sunStrength: 1.0,
    sunDirection: new THREE.Vector3(0.58, 0.34, -0.74).normalize(),
    sunColor: new THREE.Color('#ffecc2'),
    snowDensity: 0.34,
    snowSpeed: 0.35,
    snowWind: 0.4,
    snowSparkle: 1.0,
    snowColor: new THREE.Color('#fff5d6'),
    foliageInner: new THREE.Color('#053017'),
    foliageOuter: new THREE.Color('#0f6e38'),
    foliageTip: new THREE.Color('#ffcb57'),
    ribbonPrimary: new THREE.Color('#f59e0b'),
    ribbonSecondary: new THREE.Color('#e11d48'),
    starColor: new THREE.Color('#ffe388'),
    groundInner: new THREE.Color('#ffd57a'),
    groundOuter: new THREE.Color('#7cd0ff'),
    floorGlowColor: new THREE.Color('#98bbd9'),
    bloomStrength: 0.24,
    bloomRadius: 0.36,
    bloomThreshold: 0.86,
    exposure: 0.94,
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
