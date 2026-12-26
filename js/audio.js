/**
 * Web Audio API 기반 초저지연 리듬 신스 및 메트로놈 엔진
 */

export class RhythmAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.metronomeEnabled = true;
    this.volume = 0.85;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      return this.ctx.resume();
    }
    return Promise.resolve();
  }

  get currentTime() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.01);
    }
  }

  setMetronome(enabled) {
    this.metronomeEnabled = enabled;
  }

  /**
   * 왼손 정박 타격음 (묵직한 우드블록 / 로우 톰)
   */
  playLeftBeat(time = null) {
    if (!this.ctx || this.muted) return;
    const t = time ?? this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(72, t + 0.09);

    gain.gain.setValueAtTime(0.55, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  /**
   * 오른손 쪼개기 타격음 (명료한 실버 림샷 / 하이 우드 클릭)
   */
  playRightTap(accent = false, time = null) {
    if (!this.ctx || this.muted) return;
    const t = time ?? this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const startFreq = accent ? 980 : 820;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.055);

    gain.gain.setValueAtTime(accent ? 0.52 : 0.42, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.07);

    // 맑은 어택 트랜지언트
    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(2200, t);
    clickOsc.frequency.exponentialRampToValueAtTime(900, t + 0.018);

    clickGain.gain.setValueAtTime(0.18, t);
    clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.02);

    clickOsc.connect(clickGain);
    clickGain.connect(this.masterGain);
    clickOsc.start(t);
    clickOsc.stop(t + 0.025);
  }

  /**
   * 가이드 메트로놈 클릭 (1박자 기준, 마디 첫 박 강조)
   */
  playMetronomeClick(time, isDownbeat = false) {
    if (!this.ctx || this.muted || !this.metronomeEnabled) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isDownbeat ? 1320 : 880, time);
    osc.frequency.exponentialRampToValueAtTime(isDownbeat ? 660 : 440, time + 0.03);

    gain.gain.setValueAtTime(isDownbeat ? 0.24 : 0.14, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.045);
  }

  /**
   * 패턴 미리듣기용 가이드 서브디비전 틱
   */
  playGuideSubdivision(time, isBeatStart = false) {
    if (!this.ctx || this.muted) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isBeatStart ? 620 : 520, time);
    gain.gain.setValueAtTime(isBeatStart ? 0.1 : 0.08, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.03);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.035);
  }

  /**
   * 미스/오타 피드백음 (낮고 절제된 둔탁음)
   */
  playMiss() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, t);
    osc.frequency.linearRampToValueAtTime(95, t + 0.09);

    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.11);
  }
}
