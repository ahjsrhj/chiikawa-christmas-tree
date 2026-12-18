export type SceneMode = 'night' | 'snow' | 'sunny';

export interface AudioMetrics {
  bass: number;
  mid: number;
  treble: number;
  energy: number;
  bins: Uint8Array;
}

export interface RippleEvent {
  origin: [number, number, number];
  startTime: number;
  hueShift: number;
}
