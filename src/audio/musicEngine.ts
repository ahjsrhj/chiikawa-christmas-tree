import { AudioMetrics } from '../types';

export interface TrackInfo {
  id: string;
  title: string;
  subtitle: string;
  bpm: number;
}

interface NoteEvent {
  /** Beat offset from loop start */
  beat: number;
  /** Duration in beats */
  dur: number;
  /** MIDI note number (60 = C4) */
  midi: number;
  /** Voice type */
  voice: 'celesta' | 'pad' | 'harp';
  /** Velocity 0..1 */
  vel: number;
}

interface SongData extends TrackInfo {
  totalBeats: number;
  notes: NoteEvent[];
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Helper to build rich arranged tracks cleanly
function buildWeWishYou(): SongData {
  // Key of G major (3/4 waltz)
  const melody: [number, number, number][] = [
    // [beat, dur, midi]
    [0, 1, 62], // D4
    [1, 1, 67], [2, 0.5, 67], [2.5, 0.5, 69], [3, 0.5, 67], [3.5, 0.5, 66],
    [4, 1, 64], [5, 1, 64], [6, 1, 64],
    [7, 1, 69], [8, 0.5, 69], [8.5, 0.5, 71], [9, 0.5, 69], [9.5, 0.5, 67],
    [10, 1, 66], [11, 1, 62], [12, 1, 62],
    [13, 1, 71], [14, 0.5, 71], [14.5, 0.5, 72], [15, 0.5, 71], [15.5, 0.5, 69],
    [16, 1, 67], [17, 1, 64], [18, 0.5, 62], [18.5, 0.5, 62],
    [19, 1, 64], [20, 1, 69], [21, 1, 66], [22, 2.5, 67],
    // Good tidings bridge
    [25, 1, 62], [26, 1, 67], [27, 1, 67], [28, 1, 67], [29, 2, 66],
    [31, 1, 66], [32, 1, 67], [33, 1, 66], [34, 1, 64], [35, 2, 62],
    [37, 1, 69], [38, 1, 71], [39, 1, 69], [40, 1, 67], [41, 1, 74], [42, 1, 62],
    [43, 0.5, 62], [43.5, 0.5, 62], [44, 1, 64], [45, 1, 69], [46, 1, 66], [47, 2.8, 67]
  ];

  const chords: [number, number, number[]][] = [
    [1, 3, [55, 59, 62]],  // G
    [4, 3, [48, 55, 60]],  // C
    [7, 3, [57, 60, 64]],  // Am
    [10, 3, [50, 54, 57]], // D
    [13, 3, [47, 54, 59]], // Bm
    [16, 3, [52, 55, 59]], // Em
    [19, 3, [48, 52, 57]], // C/D
    [22, 3, [55, 59, 62]], // G
    [26, 3, [55, 59, 62]], // G
    [29, 3, [50, 54, 57]], // D
    [32, 3, [52, 55, 59]], // Em
    [35, 3, [50, 54, 57]], // D
    [38, 3, [55, 59, 62]], // G
    [41, 3, [50, 54, 57]], // D
    [44, 3, [48, 54, 57]], // C-D7
    [47, 3, [55, 59, 62]]  // G
  ];

  const notes: NoteEvent[] = [];
  for (const [b, d, m] of melody) {
    notes.push({ beat: b, dur: d, midi: m + 12, voice: 'celesta', vel: 0.78 });
    notes.push({ beat: b, dur: d, midi: m, voice: 'harp', vel: 0.32 });
  }
  for (const [b, d, chord] of chords) {
    for (const m of chord) {
      notes.push({ beat: b, dur: d, midi: m, voice: 'pad', vel: 0.24 });
    }
    // Gentle waltz harp bass arpeggio
    notes.push({ beat: b, dur: 1.2, midi: chord[0] - 12, voice: 'harp', vel: 0.52 });
    notes.push({ beat: b + 1, dur: 0.9, midi: chord[1], voice: 'harp', vel: 0.34 });
    notes.push({ beat: b + 2, dur: 0.9, midi: chord[2], voice: 'harp', vel: 0.34 });
  }

  return {
    id: 'we-wish-you',
    title: 'We Wish You a Merry Christmas',
    subtitle: '祝你圣诞快乐 · 八音盒幻想曲',
    bpm: 132,
    totalBeats: 50,
    notes
  };
}

function buildSilentNight(): SongData {
  // Key of C major (6/8 lullaby)
  const melody: [number, number, number][] = [
    [0, 1.5, 67], [1.5, 0.5, 69], [2, 1, 67], [3, 3, 64],
    [6, 1.5, 67], [7.5, 0.5, 69], [8, 1, 67], [9, 3, 64],
    [12, 2, 74], [14, 1, 74], [15, 3, 71],
    [18, 2, 72], [20, 1, 72], [21, 3, 67],
    [24, 2, 69], [26, 1, 69], [27, 1.5, 72], [28.5, 0.5, 71], [29, 1, 69],
    [30, 1.5, 67], [31.5, 0.5, 69], [32, 1, 67], [33, 3, 64],
    [36, 2, 69], [38, 1, 69], [39, 1.5, 72], [40.5, 0.5, 71], [41, 1, 69],
    [42, 1.5, 67], [43.5, 0.5, 69], [44, 1, 67], [45, 3, 64],
    [48, 2, 74], [50, 1, 74], [51, 1.5, 77], [52.5, 0.5, 74], [53, 1, 71],
    [54, 3, 72], [57, 3, 76],
    [60, 1.5, 72], [61.5, 0.5, 67], [62, 1, 64], [63, 1.5, 67], [64.5, 0.5, 65], [65, 1, 62],
    [66, 5.5, 60]
  ];

  const chords: [number, number, number[]][] = [
    [0, 6, [48, 55, 60]],  // C
    [6, 6, [48, 55, 60]],  // C
    [12, 6, [55, 59, 62]], // G
    [18, 6, [48, 55, 60]], // C
    [24, 6, [53, 57, 60]], // F
    [30, 6, [48, 55, 60]], // C
    [36, 6, [53, 57, 60]], // F
    [42, 6, [48, 55, 60]], // C
    [48, 6, [55, 59, 62]], // G7
    [54, 6, [48, 55, 60]], // C
    [60, 3, [48, 55, 60]], // C
    [63, 3, [55, 59, 62]], // G7
    [66, 6, [48, 55, 60]]  // C
  ];

  const notes: NoteEvent[] = [];
  for (const [b, d, m] of melody) {
    notes.push({ beat: b, dur: d, midi: m + 12, voice: 'celesta', vel: 0.72 });
  }
  for (const [b, d, chord] of chords) {
    for (const m of chord) {
      notes.push({ beat: b, dur: d, midi: m, voice: 'pad', vel: 0.28 });
    }
    // Dreamy rolling harp lullaby
    for (let step = 0; step < d; step += 1.5) {
      const idx = Math.floor(step / 1.5) % chord.length;
      notes.push({ beat: b + step, dur: 1.8, midi: chord[idx] + (idx === 0 ? -12 : 0), voice: 'harp', vel: 0.42 });
    }
  }

  return {
    id: 'silent-night',
    title: 'Silent Night',
    subtitle: '平安夜 · 星空弦乐与钢片琴',
    bpm: 98,
    totalBeats: 72,
    notes
  };
}

function buildJingleBells(): SongData {
  // Key of C major (4/4 festive)
  const melody: [number, number, number][] = [
    [0, 1, 64], [1, 1, 64], [2, 2, 64],
    [4, 1, 64], [5, 1, 64], [6, 2, 64],
    [8, 1, 64], [9, 1, 67], [10, 1.5, 60], [11.5, 0.5, 62],
    [12, 3.5, 64],
    [16, 1, 65], [17, 1, 65], [18, 1.5, 65], [19.5, 0.5, 65],
    [20, 1, 65], [21, 1, 64], [22, 1, 64], [23, 0.5, 64], [23.5, 0.5, 64],
    [24, 1, 64], [25, 1, 62], [26, 1, 62], [27, 1, 64],
    [28, 2, 62], [30, 2, 67],
    // Repeat with joyful ending
    [32, 1, 64], [33, 1, 64], [34, 2, 64],
    [36, 1, 64], [37, 1, 64], [38, 2, 64],
    [40, 1, 64], [41, 1, 67], [42, 1.5, 60], [43.5, 0.5, 62],
    [44, 3.5, 64],
    [48, 1, 65], [49, 1, 65], [50, 1.5, 65], [51.5, 0.5, 65],
    [52, 1, 65], [53, 1, 64], [54, 1, 64], [55, 0.5, 64], [55.5, 0.5, 64],
    [56, 1, 67], [57, 1, 67], [58, 1, 65], [59, 1, 62],
    [60, 3.6, 60]
  ];

  const chords: [number, number, number[]][] = [
    [0, 4, [48, 55, 60]], [4, 4, [48, 55, 60]], [8, 4, [48, 55, 60]], [12, 4, [48, 55, 60]],
    [16, 4, [53, 57, 60]], [20, 4, [48, 55, 60]], [24, 4, [50, 57, 62]], [28, 4, [55, 59, 62]],
    [32, 4, [48, 55, 60]], [36, 4, [48, 55, 60]], [40, 4, [48, 55, 60]], [44, 4, [48, 55, 60]],
    [48, 4, [53, 57, 60]], [52, 4, [48, 55, 60]], [56, 4, [55, 59, 62]], [60, 4, [48, 55, 60]]
  ];

  const notes: NoteEvent[] = [];
  for (const [b, d, m] of melody) {
    notes.push({ beat: b, dur: d, midi: m + 12, voice: 'celesta', vel: 0.80 });
  }
  for (const [b, d, chord] of chords) {
    for (const m of chord) {
      notes.push({ beat: b, dur: d, midi: m, voice: 'pad', vel: 0.22 });
    }
    // Bouncy sleigh-ride harp accompaniment
    notes.push({ beat: b, dur: 0.8, midi: chord[0] - 12, voice: 'harp', vel: 0.54 });
    notes.push({ beat: b + 1, dur: 0.8, midi: chord[1], voice: 'harp', vel: 0.36 });
    notes.push({ beat: b + 2, dur: 0.8, midi: chord[2], voice: 'harp', vel: 0.44 });
    notes.push({ beat: b + 3, dur: 0.8, midi: chord[1], voice: 'harp', vel: 0.34 });
  }

  return {
    id: 'jingle-bells',
    title: 'Jingle Bells',
    subtitle: '铃儿响叮当 · 晶莹雪铃变奏',
    bpm: 148,
    totalBeats: 64,
    notes
  };
}

function buildCarolOfTheBells(): SongData {
  // E minor hypnotic 3/4 crystalline chime ostinato
  const notes: NoteEvent[] = [];
  const totalBars = 16;
  const bassLine = [52, 52, 50, 50, 48, 48, 47, 47, 52, 50, 48, 47, 52, 50, 48, 47];

  for (let bar = 0; bar < totalBars; bar++) {
    const b = bar * 3;
    // Iconic 4-note motif: G - F# - G - E
    const octShift = bar >= 8 && bar < 12 ? 12 : 0;
    notes.push({ beat: b + 0.0, dur: 0.9, midi: 67 + octShift, voice: 'celesta', vel: 0.78 });
    notes.push({ beat: b + 1.0, dur: 0.45, midi: 66 + octShift, voice: 'celesta', vel: 0.62 });
    notes.push({ beat: b + 1.5, dur: 0.45, midi: 67 + octShift, voice: 'celesta', vel: 0.70 });
    notes.push({ beat: b + 2.0, dur: 0.9, midi: 64 + octShift, voice: 'celesta', vel: 0.65 });

    // Counter-melody bell accents on upper register
    if (bar >= 4 && bar < 8) {
      const highNotes = [71, 71, 69, 69];
      notes.push({ beat: b, dur: 2.8, midi: highNotes[bar - 4] + 12, voice: 'celesta', vel: 0.55 });
    } else if (bar >= 8 && bar < 12) {
      const soar = [76, 74, 72, 71];
      notes.push({ beat: b, dur: 2.8, midi: soar[bar - 8], voice: 'harp', vel: 0.58 });
    }

    // Lush descending minor pad + resonant harp bass
    const bass = bassLine[bar];
    notes.push({ beat: b, dur: 3.0, midi: bass, voice: 'pad', vel: 0.28 });
    notes.push({ beat: b, dur: 3.0, midi: bass + 7, voice: 'pad', vel: 0.22 });
    notes.push({ beat: b, dur: 1.5, midi: bass - 12, voice: 'harp', vel: 0.52 });
  }

  return {
    id: 'carol-of-bells',
    title: 'Carol of the Bells',
    subtitle: '钟声颂歌 · 极光水晶编钟',
    bpm: 162,
    totalBeats: totalBars * 3,
    notes
  };
}

export class FestiveMusicEngine {
  public readonly tracks: SongData[];
  private currentTrackIdx = 0;
  private isPlaying = false;
  private isMuted = false;
  private volume = 0.78;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(64));

  private schedulerId: number | null = null;
  private loopStartTime = 0;
  private lastScheduledBeat = -0.01;
  private smoothBass = 0;
  private smoothMid = 0;
  private smoothTreble = 0;
  private smoothEnergy = 0;

  private onChangeListeners: Array<() => void> = [];

  // Pentatonic chime scale for delightful tap feedback (C major / G major luminous bells)
  private readonly chimeScale = [72, 74, 76, 79, 81, 84, 86, 88, 91];
  private lastChimeIdx = 0;

  constructor() {
    this.tracks = [
      buildWeWishYou(),
      buildSilentNight(),
      buildJingleBells(),
      buildCarolOfTheBells()
    ];
  }

  public onStateChange(cb: () => void): void {
    this.onChangeListeners.push(cb);
  }

  private emitChange(): void {
    for (const cb of this.onChangeListeners) cb();
  }

  public getCurrentTrack(): TrackInfo {
    const t = this.tracks[this.currentTrackIdx];
    return { id: t.id, title: t.title, subtitle: t.subtitle, bpm: t.bpm };
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : this.volume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.82;
      this.freqBins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      // Silky stereo cathedral hall reverb
      const convolver = this.ctx.createConvolver();
      convolver.buffer = this.createHallImpulse(this.ctx, 2.5, 2.8);

      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 0.72;

      this.wetGain = this.ctx.createGain();
      this.wetGain.gain.value = 0.56;

      this.dryGain.connect(this.masterGain);
      this.wetGain.connect(convolver);
      convolver.connect(this.masterGain);

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createHallImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const buffer = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        const white = (Math.random() * 2 - 1) * env;
        // Soft lowpass smoothing so reverb tail feels warm and velvety
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * 0.75;
      }
    }
    return buffer;
  }

  public start(): void {
    const ctx = this.ensureContext();
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.loopStartTime = ctx.currentTime + 0.08;
    this.lastScheduledBeat = -0.01;
    this.startScheduler();
    this.emitChange();
  }

  public pause(): void {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    this.emitChange();
  }

  public togglePlay(): void {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.start();
    }
  }

  public nextTrack(): void {
    this.currentTrackIdx = (this.currentTrackIdx + 1) % this.tracks.length;
    this.restartTrackIfPlaying();
    this.emitChange();
  }

  public prevTrack(): void {
    this.currentTrackIdx = (this.currentTrackIdx - 1 + this.tracks.length) % this.tracks.length;
    this.restartTrackIfPlaying();
    this.emitChange();
  }

  public toggleMute(): void {
    this.isMuted = !this.isMuted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
    this.emitChange();
  }

  private restartTrackIfPlaying(): void {
    if (this.isPlaying && this.ctx) {
      this.loopStartTime = this.ctx.currentTime + 0.08;
      this.lastScheduledBeat = -0.01;
    }
  }

  private startScheduler(): void {
    if (this.schedulerId !== null) window.clearInterval(this.schedulerId);
    const lookAheadSec = 0.22;

    this.schedulerId = window.setInterval(() => {
      if (!this.isPlaying || !this.ctx) return;
      const track = this.tracks[this.currentTrackIdx];
      const secPerBeat = 60 / track.bpm;
      const now = this.ctx.currentTime;
      const currentBeat = (now - this.loopStartTime) / secPerBeat;
      const windowEndBeat = currentBeat + lookAheadSec / secPerBeat;

      // Handle seamless looping
      if (currentBeat >= track.totalBeats) {
        this.loopStartTime += track.totalBeats * secPerBeat;
        this.lastScheduledBeat -= track.totalBeats;
      }

      const relNow = (now - this.loopStartTime) / secPerBeat;
      const relEnd = relNow + lookAheadSec / secPerBeat;

      for (const note of track.notes) {
        if (note.beat > this.lastScheduledBeat && note.beat <= relEnd) {
          const playTime = Math.max(now, this.loopStartTime + note.beat * secPerBeat);
          const durSec = note.dur * secPerBeat;
          this.triggerVoice(note.voice, midiToFreq(note.midi), playTime, durSec, note.vel);
        }
      }
      this.lastScheduledBeat = Math.max(this.lastScheduledBeat, relEnd);
    }, 55);
  }

  /** Play a magical sparkling crystal bell chime when user taps the Christmas tree */
  public playTapChime(): void {
    const ctx = this.ensureContext();
    if (this.isMuted) return;

    const now = ctx.currentTime;
    // Pick an ascending/sparkling harmonic interval from the pentatonic scale
    this.lastChimeIdx = (this.lastChimeIdx + 1 + Math.floor(Math.random() * 2)) % this.chimeScale.length;
    const baseMidi = this.chimeScale[this.lastChimeIdx];
    const sparkleMidi = this.chimeScale[(this.lastChimeIdx + 2) % this.chimeScale.length];

    this.triggerVoice('celesta', midiToFreq(baseMidi), now, 1.35, 0.55);
    this.triggerVoice('celesta', midiToFreq(sparkleMidi), now + 0.055, 1.15, 0.36);
  }

  private triggerVoice(
    voice: 'celesta' | 'pad' | 'harp',
    freq: number,
    startTime: number,
    dur: number,
    vel: number
  ): void {
    if (!this.ctx || !this.dryGain || !this.wetGain) return;
    const ctx = this.ctx;

    if (voice === 'celesta') {
      // Crystal music box / celesta: pure sine + bell overtone shimmer
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      const gain2 = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2.0, startTime);

      const peak = vel * 0.24;
      const tail = Math.min(2.2, Math.max(0.75, dur * 1.45));

      gain1.gain.setValueAtTime(0.0001, startTime);
      gain1.gain.linearRampToValueAtTime(peak, startTime + 0.012);
      gain1.gain.exponentialRampToValueAtTime(0.0001, startTime + tail);

      gain2.gain.setValueAtTime(0.0001, startTime);
      gain2.gain.linearRampToValueAtTime(peak * 0.22, startTime + 0.008);
      gain2.gain.exponentialRampToValueAtTime(0.0001, startTime + tail * 0.42);

      osc1.connect(gain1);
      osc2.connect(gain2);
      gain1.connect(this.dryGain);
      gain1.connect(this.wetGain);
      gain2.connect(this.wetGain);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + tail + 0.05);
      osc2.stop(startTime + tail * 0.45 + 0.05);
    } else if (voice === 'harp') {
      // Warm plucked winter harp
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(freq * 3.8, startTime);
      filter.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 1.15), startTime + 0.65);

      const peak = vel * 0.22;
      const tail = Math.min(1.9, Math.max(0.65, dur * 1.35));
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + tail);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.dryGain);
      gain.connect(this.wetGain);

      osc.start(startTime);
      osc.stop(startTime + tail + 0.05);
    } else {
      // Silky detuned warm winter strings pad
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      oscA.type = 'sawtooth';
      oscB.type = 'triangle';
      oscA.frequency.setValueAtTime(freq * 0.997, startTime);
      oscB.frequency.setValueAtTime(freq * 1.003, startTime);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(860, startTime);

      const peak = vel * 0.14;
      const attack = Math.min(0.45, dur * 0.35);
      const release = 0.85;
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + attack);
      gain.gain.setValueAtTime(peak * 0.88, startTime + Math.max(attack, dur * 0.85));
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur + release);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(gain);
      gain.connect(this.dryGain);
      gain.connect(this.wetGain);

      oscA.start(startTime);
      oscB.start(startTime);
      oscA.stop(startTime + dur + release + 0.06);
      oscB.stop(startTime + dur + release + 0.06);
    }
  }

  public sampleMetrics(elapsed: number): AudioMetrics {
    if (this.analyser && this.isPlaying && !this.isMuted) {
      this.analyser.getByteFrequencyData(this.freqBins);
      const len = this.freqBins.length;

      let bassSum = 0;
      let midSum = 0;
      let trebleSum = 0;

      const bassEnd = Math.floor(len * 0.16);
      const midEnd = Math.floor(len * 0.52);

      for (let i = 0; i < len; i++) {
        const val = this.freqBins[i] / 255;
        if (i < bassEnd) bassSum += val;
        else if (i < midEnd) midSum += val;
        else trebleSum += val;
      }

      const rawBass = bassSum / Math.max(1, bassEnd);
      const rawMid = midSum / Math.max(1, midEnd - bassEnd);
      const rawTreble = trebleSum / Math.max(1, len - midEnd);
      const rawEnergy = rawBass * 0.4 + rawMid * 0.4 + rawTreble * 0.2;

      this.smoothBass += (rawBass - this.smoothBass) * 0.18;
      this.smoothMid += (rawMid - this.smoothMid) * 0.18;
      this.smoothTreble += (rawTreble - this.smoothTreble) * 0.22;
      this.smoothEnergy += (rawEnergy - this.smoothEnergy) * 0.16;
    } else {
      // Gentle ambient breathing fallback when paused so particles stay softly alive
      const ambient = 0.08 + 0.05 * Math.sin(elapsed * 1.6);
      this.smoothBass += (ambient - this.smoothBass) * 0.08;
      this.smoothMid += (ambient * 0.8 - this.smoothMid) * 0.08;
      this.smoothTreble += (ambient * 0.7 - this.smoothTreble) * 0.08;
      this.smoothEnergy += (ambient - this.smoothEnergy) * 0.08;
      this.freqBins.fill(0);
    }

    return {
      bass: this.smoothBass,
      mid: this.smoothMid,
      treble: this.smoothTreble,
      energy: this.smoothEnergy,
      bins: this.freqBins
    };
  }
}
