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

  /**
   * 기기 오디오 출력 버퍼 지연(초) 추정치
   */
  get outputLatency() {
    if (!this.ctx) return 0;
    const out = Number(this.ctx.outputLatency);
    if (Number.isFinite(out) && out > 0 && out < 0.3) return out;
    const base = Number(this.ctx.baseLatency);
    if (Number.isFinite(base) && base > 0 && base < 0.3) return base;
    return 0;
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
   * 왼손 정박 타격음 (따뜻하고 묵직한 우드블록)
   */
  playLeftBeat(time = null) {
    if (!this.ctx || this.muted) return;
    const t = time ?? this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, t);
    osc.frequency.exponentialRampToValueAtTime(75, t + 0.09);

    gain.gain.setValueAtTime(0.55, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  /**
   * 오른손 쪼개기 타격음 (명료한 하이 우드 클릭)
   */
  playRightTap(accent = false, time = null) {
    if (!this.ctx || this.muted) return;
    const t = time ?? this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const startFreq = accent ? 960 : 810;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.055);

    gain.gain.setValueAtTime(accent ? 0.52 : 0.42, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.07);

    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(2100, t);
    clickOsc.frequency.exponentialRampToValueAtTime(880, t + 0.018);

    clickGain.gain.setValueAtTime(0.16, t);
    clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.02);

    clickOsc.connect(clickGain);
    clickGain.connect(this.masterGain);
    clickOsc.start(t);
    clickOsc.stop(t + 0.025);
  }

  /**
   * 가이드 메트로놈 클릭 (1박자 기준)
   */
  playMetronomeClick(time, isDownbeat = false) {
    if (!this.ctx || this.muted || !this.metronomeEnabled) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isDownbeat ? 1320 : 880, time);
    osc.frequency.exponentialRampToValueAtTime(isDownbeat ? 660 : 440, time + 0.03);

    gain.gain.setValueAtTime(isDownbeat ? 0.25 : 0.15, time);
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
    gain.gain.setValueAtTime(isBeatStart ? 0.11 : 0.09, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.03);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.035);
  }
}
